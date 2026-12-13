// あそびの えらびかたが ちがっても、あるく ときと とまる ときは そろえる。
export function canWalk({ mode, saveBlocked, islandLoading, forestLoading, transitioning,
  homePaused, playTimer, ui, help, adventure, harborErrands, learning, invitation, landmark }) {
  return mode === 'play' && !saveBlocked && !islandLoading && !forestLoading &&
    !transitioning && !homePaused && !playTimer.paused && !ui.panelOpen &&
    !help.modal && !adventure.modal && !harborErrands.modal && !learning.modal &&
    !invitation?.dialogOpen && !landmark?.active;
}

// うごかない あいだは、ふきだしと まわりの おおきさを よみなおさない。
export function bubbleLayoutChanged(previous, next) {
  return !previous || previous.mode !== next.mode || previous.width !== next.width ||
    previous.height !== next.height || previous.visible !== next.visible ||
    Math.abs(previous.x-next.x) >= 1 || Math.abs(previous.y-next.y) >= 1 ||
    next.now - previous.now >= 250;
}
