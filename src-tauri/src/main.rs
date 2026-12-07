#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod platform;
mod state;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use state::{Display, Gate};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{
    Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Clone, Serialize, Deserialize)]
struct Cue {
    x: f64,
    y: f64,
    roll: f64,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    #[serde(default)]
    link: String,
    epoch: u64,
    active: bool,
    cue: Cue,
    settings: Value,
    status: String,
    ready: bool,
    connected: bool,
    sensor: bool,
    progress: f64,
    message: String,
    latency: Option<f64>,
    expires_at: f64,
}
struct Native {
    gate: Mutex<Gate>,
    snapshot: Mutex<Option<Snapshot>>,
    pairing: Mutex<Option<String>>,
    displays: Mutex<Vec<Display>>,
    mode: Mutex<String>,
    shortcut: Mutex<String>,
    error: Mutex<Option<String>>,
    quitting: AtomicBool,
}
impl Default for Native {
    fn default() -> Self {
        Self {
            gate: Mutex::new(Gate::default()),
            snapshot: Mutex::new(None),
            pairing: Mutex::new(None),
            displays: Mutex::new(vec![]),
            mode: Mutex::new("all".into()),
            shortcut: Mutex::new("CommandOrControl+Shift+X".into()),
            error: Mutex::new(None),
            quitting: AtomicBool::new(false),
        }
    }
}
fn allowed(w: &WebviewWindow, labels: &[&str]) -> Result<(), String> {
    if labels.contains(&w.label()) {
        Ok(())
    } else {
        Err("Command not permitted from this window".into())
    }
}
fn clear_overlays(app: &tauri::AppHandle) {
    for (label, w) in app.webview_windows() {
        if label.starts_with("overlay-") {
            let _ = w.hide();
            let _=w.eval("document.querySelectorAll('canvas').forEach(c=>{const x=c.getContext('2d');if(x)x.clearRect(0,0,c.width,c.height)})");
        }
    }
}
fn control(app: &tauri::AppHandle, action: Value) {
    let native = app.state::<Native>();
    let kind = action["type"].as_str().unwrap_or("");
    let epoch = {
        let mut gate = native.gate.lock().unwrap();
        if kind == "start" {
            gate.arm();
        } else if matches!(
            kind,
            "stop" | "pause" | "invalidate" | "disconnect" | "pair" | "calibrate"
        ) {
            gate.stop();
        }
        gate.epoch
    };
    if matches!(
        kind,
        "stop" | "pause" | "invalidate" | "disconnect" | "pair" | "calibrate"
    ) {
        clear_overlays(app);
        if let Some(s) = native.snapshot.lock().unwrap().as_mut() {
            s.active = false;
            s.epoch = epoch;
            s.status = if kind == "stop" { "stopped" } else { "paused" }.into();
            let _ = app.emit("desktop-state", s.clone());
        }
    }
    let _ = app.emit_to(
        "controller",
        "desktop-action",
        json!({"epoch":epoch,"action":action}),
    );
}
#[tauri::command]
fn desktop_action(
    window: WebviewWindow,
    app: tauri::AppHandle,
    action: Value,
) -> Result<(), String> {
    allowed(&window, &["main", "controls"])?;
    let kind = action["type"].as_str().ok_or("Missing action")?;
    if ![
        "start",
        "pause",
        "stop",
        "calibrate",
        "pair",
        "disconnect",
        "settings",
        "sync",
    ]
    .contains(&kind)
        || action.to_string().len() > 8192
    {
        return Err("Invalid action".into());
    }
    control(&app, action);
    Ok(())
}
#[tauri::command]
fn desktop_bootstrap(window: WebviewWindow, app: tauri::AppHandle) -> Result<Value, String> {

    let n = app.state::<Native>();
    if !["main", "controls", "controller"].contains(&window.label())
        && !window.label().starts_with("overlay-")
    {
        return Err("Unknown window".into());
    }
    Ok(
        json!({"epoch":n.gate.lock().unwrap().epoch,"snapshot":*n.snapshot.lock().unwrap(),"shortcut":*n.shortcut.lock().unwrap(),"error":*n.error.lock().unwrap(),"pairing":if window.label()=="main"{n.pairing.lock().unwrap().clone()}else{None}}),
    )
}
#[tauri::command]
fn desktop_publish(
    window: WebviewWindow,
    app: tauri::AppHandle,
    mut snapshot: Snapshot,
    pairing: Option<String>,
) -> Result<(), String> {
    allowed(&window, &["controller"])?;
    if ![
        snapshot.cue.x,
        snapshot.cue.y,
        snapshot.cue.roll,
        snapshot.progress,
        snapshot.expires_at,
    ]
    .iter()
    .all(|n| n.is_finite())
        || snapshot.cue.x.abs() > 1.0
        || snapshot.cue.y.abs() > 1.0
        || snapshot.cue.roll.abs() > 8.0
        || snapshot.settings.to_string().len() > 4096
        || snapshot.message.len() > 1024
        || pairing.as_ref().is_some_and(|p| p.len() > 4096)
    {
        return Err("Invalid controller frame".into());
    }
    let n = app.state::<Native>();
    {
        let mut gate = n.gate.lock().unwrap();
        if !gate.accept(snapshot.epoch, snapshot.active) {
            return Ok(());
        }
        snapshot.active = gate.active;
    }
    if !snapshot.active
        && n.snapshot
            .lock()
            .unwrap()
            .as_ref()
            .is_some_and(|s| s.active)
    {
        clear_overlays(&app);
    }
    *n.snapshot.lock().unwrap() = Some(snapshot.clone());
    let changed = *n.pairing.lock().unwrap() != pairing;
    if changed {
        *n.pairing.lock().unwrap() = pairing.clone();
        app.emit_to("main", "desktop-pairing", pairing)
            .map_err(|e| e.to_string())?;
    }
    app.emit("desktop-state", snapshot)
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn overlay_ready(window: WebviewWindow, app: tauri::AppHandle, epoch: u64) -> Result<(), String> {
    if !window.label().starts_with("overlay-") {
        return Err("Not an overlay".into());
    }
    let n = app.state::<Native>();
    let g = n.gate.lock().unwrap();
    if g.epoch == epoch && g.active {
        window.show().map_err(|e| e.to_string())?;
    }
    Ok(())
}
fn show(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
    if let Some(w) = app.get_webview_window("controls") {
        let _ = w.show();
    }
}
#[tauri::command]
fn show_dashboard(window: WebviewWindow, app: tauri::AppHandle) -> Result<(), String> {
    allowed(&window, &["main", "controls"])?;
    show(&app);
    Ok(())
}
#[tauri::command]
fn hide_dashboard(window: WebviewWindow) -> Result<(), String> {
    allowed(&window, &["main"])?;
    window.hide().map_err(|e| e.to_string())
}
#[tauri::command]
fn set_stop_shortcut(
    window: WebviewWindow,
    app: tauri::AppHandle,
    shortcut: String,
) -> Result<(), String> {
    allowed(&window, &["main"])?;
    if shortcut.len() > 100 || !shortcut.contains('+') {
        return Err("Use a modified shortcut, for example CommandOrControl+Shift+X".into());
    }
    let key: Shortcut = shortcut.parse().map_err(|_| "Invalid shortcut")?;
    let n = app.state::<Native>();
    let old = n.shortcut.lock().unwrap().clone();
    if old == shortcut {
        return Ok(());
    }
    app.global_shortcut()
        .register(key)
        .map_err(|_| "Shortcut unavailable; choose another combination")?;
    if let Ok(previous) = old.parse::<Shortcut>() {
        let _ = app.global_shortcut().unregister(previous);
    }
    *n.shortcut.lock().unwrap() = shortcut.clone();
    *n.error.lock().unwrap() = None;
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join("stop-shortcut.txt"), shortcut).map_err(|e| e.to_string())
}
#[tauri::command]
fn set_monitors(window: WebviewWindow, app: tauri::AppHandle, mode: String) -> Result<(), String> {
    allowed(&window, &["main"])?;
    if mode != "all" && mode != "primary" {
        return Err("Unknown monitor selection".into());
    }
    *app.state::<Native>().mode.lock().unwrap() = mode;
    reconcile(&app)
}
fn reconcile(app: &tauri::AppHandle) -> Result<(), String> {
    let main = app
        .get_webview_window("main")
        .ok_or("Dashboard unavailable")?;
    let n = app.state::<Native>();
    let monitors = if *n.mode.lock().unwrap() == "primary" {
        main.primary_monitor()
            .map_err(|e| e.to_string())?
            .into_iter()
            .collect()
    } else {
        main.available_monitors().map_err(|e| e.to_string())?
    };
    let displays: Vec<Display> = monitors
        .iter()
        .map(|m| Display {
            name: m.name().cloned().unwrap_or_default(),
            x: m.position().x,
            y: m.position().y,
            width: m.size().width,
            height: m.size().height,
            scale: m.scale_factor(),
        })
        .collect();
    if *n.displays.lock().unwrap() == displays {
        return Ok(());
    }
    control(app, json!({"type":"invalidate"}));
    for (label, w) in app.webview_windows() {
        if label.starts_with("overlay-") {
            let _ = w.destroy();
        }
    }
    for (i, d) in displays.iter().enumerate() {
        let (width, height) = d.logical_size();
        let w = WebviewWindowBuilder::new(
            app,
            format!("overlay-{i}"),
            WebviewUrl::App("desktop.html".into()),
        )
        .title("Comfort Zone overlay")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .resizable(false)
        .inner_size(width, height)
        .additional_browser_args(
            "--disable-background-timer-throttling --disable-renderer-backgrounding",
        )
        .on_navigation(|u| {
            u.scheme() == "tauri"
                || u.host_str() == Some("tauri.localhost")
                || (cfg!(debug_assertions) && u.host_str() == Some("127.0.0.1"))
        })
        .build()
        .map_err(|e| e.to_string())?;
        w.set_position(PhysicalPosition::new(d.x, d.y))
            .map_err(|e| e.to_string())?;
        w.set_size(PhysicalSize::new(d.width, d.height))
            .map_err(|e| e.to_string())?;
        platform::configure(&w)?;
    }
    if let (Some(d), Some(hud)) = (displays.first(), app.get_webview_window("controls")) {
        hud.set_position(PhysicalPosition::new(d.x + 24, d.y + 24))
            .map_err(|e| e.to_string())?;
    }
    *n.displays.lock().unwrap() = displays;
    Ok(())
}
#[tauri::command]
fn controller_error(
    window: WebviewWindow,
    app: tauri::AppHandle,
    stage: String,
) -> Result<(), String> {
    allowed(&window, &["controller"])?;
    let message = format!(
        "Desktop controller failed at {}. Restart the app.",
        stage.chars().take(100).collect::<String>()
    );
    eprintln!("{}", message);
    *app.state::<Native>().error.lock().unwrap() = Some(message.clone());
    app.emit("desktop-error", message)
        .map_err(|e| e.to_string())
}
fn main() {
    let app=tauri::Builder::default().manage(Native::default())

 .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app,_,event|{if event.state()==ShortcutState::Pressed{control(app,json!({"type":"stop"}));}}).build())
 .invoke_handler(tauri::generate_handler![desktop_action,desktop_bootstrap,desktop_publish,overlay_ready,show_dashboard,hide_dashboard,set_stop_shortcut,set_monitors,controller_error])
 .on_window_event(|w,event|{if let tauri::WindowEvent::CloseRequested{api,..}=event{if !w.app_handle().state::<Native>().quitting.load(Ordering::Relaxed){api.prevent_close();if w.label()=="main"{let _=w.hide();}else if w.label()=="controls"{control(w.app_handle(),json!({"type":"stop"}));let _=w.hide();}}}if w.label()=="main"{if let tauri::WindowEvent::Resized(_)=event{if w.is_minimized().unwrap_or(false){let _=w.hide();}}}})
 .setup(|app|{
  let handle=app.handle();
  WebviewWindowBuilder::new(handle,"controller",WebviewUrl::App("desktop.html".into())).title("Comfort Zone controller").visible(false).skip_taskbar(true).background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled).additional_browser_args("--disable-background-timer-throttling --disable-renderer-backgrounding").on_navigation(|u|u.scheme()=="tauri"||u.host_str()==Some("tauri.localhost")||(cfg!(debug_assertions)&&u.host_str()==Some("127.0.0.1"))).build()?;
  WebviewWindowBuilder::new(handle,"controls",WebviewUrl::App("desktop.html".into())).title("Comfort Zone controls").inner_size(340.0,105.0).resizable(false).always_on_top(true).skip_taskbar(true).additional_browser_args("--disable-background-timer-throttling --disable-renderer-backgrounding").on_navigation(|u|u.scheme()=="tauri"||u.host_str()==Some("tauri.localhost")||(cfg!(debug_assertions)&&u.host_str()==Some("127.0.0.1"))).build()?;
  use tauri::{menu::{Menu,MenuItem},tray::TrayIconBuilder};
  let show_item=MenuItem::with_id(handle,"show","Show dashboard",true,None::<&str>)?;let hide=MenuItem::with_id(handle,"hide","Hide dashboard",true,None::<&str>)?;let stop=MenuItem::with_id(handle,"stop","Stop all cues",true,None::<&str>)?;let exit=MenuItem::with_id(handle,"exit","Exit",true,None::<&str>)?;
  TrayIconBuilder::new().icon(app.default_window_icon().unwrap().clone()).tooltip("Comfort Zone — Stop from this menu").menu(&Menu::with_items(handle,&[&show_item,&hide,&stop,&exit])?).on_menu_event(|app,event|match event.id.as_ref(){"show"=>show(app),"hide"=>{if let Some(w)=app.get_webview_window("main"){let _=w.hide();}},"stop"=>control(app,json!({"type":"stop"})),"exit"=>{control(app,json!({"type":"disconnect"}));app.state::<Native>().quitting.store(true,Ordering::Relaxed);app.exit(0);},_=>{}}).build(handle)?;
  let saved=handle.path().app_config_dir().ok().and_then(|p|std::fs::read_to_string(p.join("stop-shortcut.txt")).ok()).unwrap_or_else(||"CommandOrControl+Shift+X".into());
  if let Ok(key)=saved.parse::<Shortcut>(){if handle.global_shortcut().register(key).is_ok(){*handle.state::<Native>().shortcut.lock().unwrap()=saved;}else{*handle.state::<Native>().error.lock().unwrap()=Some("Global Stop shortcut unavailable. Use the floating Stop or tray Stop and choose another shortcut in Settings.".into());}}
  reconcile(handle).map_err(std::io::Error::other)?;
  let ticker=handle.clone();std::thread::spawn(move||{let mut count=0;loop{std::thread::sleep(Duration::from_millis(100));if ticker.state::<Native>().quitting.load(Ordering::Relaxed){break;}let app=ticker.clone();count+=1;let monitor_tick=count%20==0;let _=ticker.run_on_main_thread(move||{let stale=app.state::<Native>().gate.lock().unwrap().stale(Instant::now());if stale{control(&app,json!({"type":"invalidate"}));}let epoch=app.state::<Native>().gate.lock().unwrap().epoch;let _=app.emit_to("controller","desktop-tick",epoch);if monitor_tick{if let Err(_)=reconcile(&app){control(&app,json!({"type":"stop"}));let _=app.emit("desktop-error","Display update failed. Restart the app before resuming.");}}});}});
  Ok(())
 }).build(tauri::generate_context!()).expect("Could not start Comfort Zone Desktop");
    app.run(|handle, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            handle
                .state::<Native>()
                .quitting
                .store(true, Ordering::Relaxed);
            clear_overlays(handle);
            let _ = handle.global_shortcut().unregister_all();
        }
    });
}


