use tauri::WebviewWindow;
#[cfg(target_os = "windows")]
pub fn configure(window: &WebviewWindow) -> Result<(), String> {
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as windows_sys::Win32::Foundation::HWND;
    unsafe {
        let existing = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, overlay_styles(existing));
        if SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        ) == 0
        {
            return Err("Could not configure native overlay window".into());
        }
    }
    window
        .set_ignore_cursor_events(true)
        .map_err(|e| e.to_string())
}
#[cfg(target_os = "macos")]
pub fn configure(window: &WebviewWindow) -> Result<(), String> {
    use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior};
    let ptr = window.ns_window().map_err(|e| e.to_string())? as *mut NSWindow;
    // Invoked only on Tauri's main/UI thread; NSWindow remains owned by Tauri.
    unsafe {
        let native = &*ptr;
        native.setLevel(3);
        native.setIgnoresMouseEvents(true);
        native.setHidesOnDeactivate(false);
        native.setCollectionBehavior(
            NSWindowCollectionBehavior::CanJoinAllSpaces
                | NSWindowCollectionBehavior::FullScreenAuxiliary
                | NSWindowCollectionBehavior::IgnoresCycle,
        );
    }
    window
        .set_ignore_cursor_events(true)
        .map_err(|e| e.to_string())
}
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn configure(_window: &WebviewWindow) -> Result<(), String> {
    Err("This release supports Windows and macOS only.".into())
}

#[cfg(target_os = "windows")]
fn overlay_styles(existing: isize) -> isize {
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    (existing & !(WS_EX_APPWINDOW as isize))
        | ((WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW) as isize)
}
#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    #[test]
    fn native_policy_is_click_through_nonactivating_and_not_on_taskbar() {
        let style = overlay_styles(WS_EX_APPWINDOW as isize);
        for flag in [
            WS_EX_LAYERED,
            WS_EX_TRANSPARENT,
            WS_EX_NOACTIVATE,
            WS_EX_TOOLWINDOW,
        ] {
            assert_ne!(style & flag as isize, 0);
        }
        assert_eq!(style & WS_EX_APPWINDOW as isize, 0);
    }
}
