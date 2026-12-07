use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Display {
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
}
impl Display {
    pub fn logical_size(&self) -> (f64, f64) {
        (
            self.width as f64 / self.scale,
            self.height as f64 / self.scale,
        )
    }
}
#[derive(Default)]
pub struct Gate {
    pub epoch: u64,
    pub armed: bool,
    pub active: bool,
    pub last_frame: Option<Instant>,
}
impl Gate {
    pub fn stop(&mut self) {
        self.epoch += 1;
        self.armed = false;
        self.active = false;
    }
    pub fn arm(&mut self) {
        self.epoch += 1;
        self.armed = true;
        self.active = false;
        self.last_frame = Some(Instant::now());
    }
    pub fn accept(&mut self, epoch: u64, active: bool) -> bool {
        if epoch != self.epoch {
            return false;
        }
        self.last_frame = Some(Instant::now());
        self.active = active && self.armed;
        true
    }
    pub fn stale(&self, now: Instant) -> bool {
        self.armed
            && self
                .last_frame
                .map(|t| now.duration_since(t) > Duration::from_millis(1200))
                .unwrap_or(true)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stop_latches_against_queued_frames() {
        let mut g = Gate::default();
        g.arm();
        let epoch = g.epoch;
        assert!(g.accept(epoch, true));
        assert!(g.active);
        g.stop();
        assert!(!g.accept(epoch, true));
        assert!(!g.active);
        assert!(g.accept(g.epoch, true));
        assert!(!g.active);
    }
    #[test]
    fn explicit_start_is_required() {
        let mut g = Gate::default();
        g.accept(0, true);
        assert!(!g.active);
        g.arm();
        assert!(g.accept(g.epoch, true));
        assert!(g.active);
    }
    #[test]
    fn watchdog_fails_closed() {
        let mut g = Gate::default();
        g.arm();
        assert!(g.stale(Instant::now() + Duration::from_secs(2)));
        g.stop();
        assert!(!g.stale(Instant::now() + Duration::from_secs(2)));
    }
    #[test]
    fn physical_display_geometry_preserves_negative_origins_and_retina() {
        let d = Display {
            name: "left".into(),
            x: -3840,
            y: -400,
            width: 3840,
            height: 2160,
            scale: 2.0,
        };
        assert_eq!(d.logical_size(), (1920.0, 1080.0));
        assert_eq!(d.x, -3840);
        let mut changed = d.clone();
        changed.scale = 1.5;
        assert_ne!(d, changed);
        changed = d.clone();
        changed.x = 0;
        assert_ne!(d, changed);
    }
}
