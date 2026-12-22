// Furthest the pupil may travel from the eye centre, in pixels.
const MAX_PUPIL_OFFSET = 8;
// How long the eyes take to glide to the Games button — keep in sync with the CSS transition.
const EYE_TRAVEL_MS = 600;
// How long the eyes take to spin and shrink into the Terminal vortex — keep in sync with .eyes.is-vortex.
const EYE_VORTEX_MS = 650;
// 1-based grid cell number defining the invisible floor row the eyes fall onto when clicked.
const EYE_PLATFORM_CELL_NUMBER = 4069;
// Downward gravitational acceleration applied to the falling eyes, in pixels per second squared.
const EYE_GRAVITY_PX_S2 = 2200;
// Fraction of impact speed kept on each bounce for the little kick-jump off the invisible ground.
const EYE_BOUNCE_RESTITUTION = 0.36;
// Upward velocity impulse given when clicking the eyes again after they have settled on the platform, in px/s.
const EYE_CLICK_HOP_VELOCITY_PX_S = 420;
// Impact speed below which the eyes stop bouncing and come to rest on the platform, in px/s.
const EYE_STOP_VELOCITY_PX_S = 140;
// Maximum physics step per animation frame, in seconds, preventing jumps after switching tabs.
const EYE_MAX_FRAME_DT_S = 0.05;
// Minimum drop distance below the divider (px) and viewport bottom margin (px) for extreme window sizes.
const EYE_MIN_FALL_PX = 60;
const EYE_PLATFORM_BOTTOM_MARGIN_PX = 16;
// Duration of the landing squash animation — keep in sync with .eyes.is-impact in style.css.
const EYE_IMPACT_SQUASH_MS = 150;

// How long the "copied" alert stays on screen, in milliseconds.
const COPY_TOAST_MS = 2400;
// Square cell edge length for the background grid, in pixels — keep in sync with --grid-cell-size in style.css.
const GRID_CELL_PX = 14;
// Maximum number of recently hovered cell numbers kept visible in the HUD sequence.
const GRID_HUD_MAX_ITEMS = 6;

const eyes = document.querySelector('.eyes');
const pupils = document.querySelectorAll('.pupil');
const gamesLink = document.getElementById('games-link');
const terminalLink = document.getElementById('terminal-link');
const copyEmailButton = document.getElementById('copy-email');
const copyToast = document.getElementById('copy-toast');
const copyToastTitle = document.getElementById('toast-title');
const copyToastDetail = document.getElementById('toast-detail');
const gridOverlay = document.getElementById('grid-overlay');
const gridCellHighlight = document.getElementById('grid-cell-highlight');
const gridHud = document.getElementById('grid-hud');
const gridHudSequence = document.getElementById('grid-hud-sequence');
const gridHudCoords = document.getElementById('grid-hud-coords');

// Pending timer that hides the alert, so a second click restarts the countdown.
let copyToastTimer;

// While the eyes are gliding to the Games button, they stop following the cursor.
let eyesAreTraveling = false;

// Current vertical drop offset of the eyes from the divider line, in pixels.
let eyeOffsetY = 0;
// Current vertical velocity of the eyes during a fall or bounce, in pixels per second.
let eyeVelocityY = 0;
// Whether the eyes have detached from the divider and fallen onto the invisible platform.
let eyesAreDetached = false;
// Active requestAnimationFrame ID for the eye drop physics loop, or null when idle.
let eyePhysicsFrame = null;
// Previous animation frame timestamp in milliseconds for delta-time integration.
let eyeLastFrameTime = null;
// Pending timer that clears the brief landing squash class after an impact.
let eyeImpactTimer = null;

// Whether the "g"-key background grid and HUD are currently visible.
let gridIsVisible = false;
// Last recorded cursor position in viewport pixels, used to highlight immediately on toggle.
let gridLastPointer = null;
// Coordinates key ("col,row") of the most recently hovered cell, preventing duplicate HUD entries.
let gridLastCellKey = null;

// Returns the centre of an element in viewport coordinates.
function centerOf(element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// Points every pupil toward a viewport coordinate, capped at the eye's edge.
function aimPupilsAt(targetX, targetY) {
  pupils.forEach((pupil) => {
    const eyeCenter = centerOf(pupil.parentElement);
    const deltaX = targetX - eyeCenter.x;
    const deltaY = targetY - eyeCenter.y;
    const angle = Math.atan2(deltaY, deltaX);
    // Move toward the target, but never past the eye's edge.
    const offset = Math.min(MAX_PUPIL_OFFSET, Math.hypot(deltaX, deltaY));
    pupil.style.transform = `translate(${Math.cos(angle) * offset}px, ${Math.sin(angle) * offset}px)`;
  });
}

// Follow the cursor, unless the eyes are mid-journey to the Games button.
// Also feed the pointer position into the background grid HUD when active.
document.addEventListener('mousemove', (event) => {
  gridLastPointer = { x: event.clientX, y: event.clientY };
  if (gridIsVisible) {
    updateGridHover(event.clientX, event.clientY);
  }
  if (eyesAreTraveling) return;
  aimPupilsAt(event.clientX, event.clientY);
});

// On Games click, glide the eyes onto the button (looking at it), then navigate.
// The Gaming link is currently commented out in index.html, so guard against it being absent.
gamesLink?.addEventListener('click', (event) => {
  event.preventDefault();
  stopEyePhysics();
  eyesAreTraveling = true;
  const destination = gamesLink.href;

  // Slide the eyes from their current centre to the Games button's centre,
  // preserving the -50% centring offset and any vertical drop offset already applied.
  const target = centerOf(gamesLink);
  const start = centerOf(eyes);
  const dx = target.x - start.x;
  const dy = target.y - start.y + eyeOffsetY;
  eyes.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

  // Look toward the destination while travelling there.
  aimPupilsAt(target.x, target.y);

  // Once the glide finishes, go to the Games page.
  setTimeout(() => { window.location.href = destination; }, EYE_TRAVEL_MS);
});

// On Terminal click, glide the eyes onto the Terminal button, then spin and shrink
// them like they are being pulled into a vortex inside the button before navigating.
terminalLink?.addEventListener('click', (event) => {
  event.preventDefault();
  stopEyePhysics();
  eyesAreTraveling = true;
  const destination = terminalLink.href;

  // Slide the eyes from their current centre to the Terminal button's centre,
  // accounting for any vertical drop offset if the eyes have already fallen.
  const target = centerOf(terminalLink);
  const start = centerOf(eyes);
  const dx = target.x - start.x;
  const dy = target.y - start.y + eyeOffsetY;
  eyes.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

  // Look toward the Terminal button during the glide.
  aimPupilsAt(target.x, target.y);

  // Once the eyes arrive over the button, spin and shrink them into the vortex.
  setTimeout(() => {
    eyes.classList.add('is-vortex');
    eyes.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(720deg) scale(0)`;
  }, EYE_TRAVEL_MS);

  // Navigate to the Terminal page as soon as the vortex animation completes.
  setTimeout(() => { window.location.href = destination; }, EYE_TRAVEL_MS + EYE_VORTEX_MS);
});

// Computes the vertical offset (in pixels below the divider) at which the bottom of the eyes
// rests directly on the invisible platform line corresponding to grid cell EYE_PLATFORM_CELL_NUMBER.
function computeEyeGroundOffsetY() {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
  const cols = Math.max(1, Math.ceil(viewportWidth / GRID_CELL_PX));
  const platformRow = Math.floor((EYE_PLATFORM_CELL_NUMBER - 1) / cols);
  // Top edge of cell 4069's row acts as the invisible floor surface.
  const rawPlatformY = platformRow * GRID_CELL_PX;

  // Recover the divider home bottom Y by subtracting the current drop offset.
  const homeBottomY = eyes.getBoundingClientRect().bottom - eyeOffsetY;
  const platformY = Math.min(
    viewportHeight - EYE_PLATFORM_BOTTOM_MARGIN_PX,
    Math.max(homeBottomY + EYE_MIN_FALL_PX, rawPlatformY)
  );
  return platformY - homeBottomY;
}

// Applies the current vertical physics offset to the eyes element while keeping horizontal centring.
function renderEyeDropPosition() {
  eyes.style.transform = `translate(-50%, calc(-50% + ${eyeOffsetY}px))`;
  // Keep pupils locked onto the last known pointer position as the eyeballs move past it.
  if (gridLastPointer && !eyesAreTraveling) {
    aimPupilsAt(gridLastPointer.x, gridLastPointer.y);
  }
}

// Plays a brief compression pulse on the eyeballs to emphasize hitting the solid invisible floor.
function triggerEyeImpactSquash() {
  eyes.classList.remove('is-impact');
  // Force a reflow so consecutive landings re-trigger the CSS keyframe animation.
  void eyes.offsetWidth;
  eyes.classList.add('is-impact');
  clearTimeout(eyeImpactTimer);
  eyeImpactTimer = setTimeout(() => eyes.classList.remove('is-impact'), EYE_IMPACT_SQUASH_MS);
}

// Cancels any running physics animation and restores CSS transform transitions cleanly.
function stopEyePhysics() {
  if (eyePhysicsFrame !== null) {
    cancelAnimationFrame(eyePhysicsFrame);
    eyePhysicsFrame = null;
  }
  eyeLastFrameTime = null;
  clearTimeout(eyeImpactTimer);
  eyes.classList.remove('is-impact');
  if (eyes.classList.contains('is-airborne')) {
    eyes.classList.remove('is-airborne');
    // Commit the current transform before any CSS transition (such as gliding to a link) begins.
    void eyes.offsetWidth;
  }
}

// Advances gravity and invisible-floor bounce by one animation frame until the eyes settle.
function stepEyePhysics(timestamp) {
  if (eyeLastFrameTime === null) {
    eyeLastFrameTime = timestamp;
  }
  const dt = Math.min(EYE_MAX_FRAME_DT_S, (timestamp - eyeLastFrameTime) / 1000);
  eyeLastFrameTime = timestamp;

  const groundOffsetY = computeEyeGroundOffsetY();
  eyeVelocityY += EYE_GRAVITY_PX_S2 * dt;
  eyeOffsetY += eyeVelocityY * dt;

  // Collide solidly with the invisible floor at line 4069 when descending and bounce upward on impact.
  if (eyeOffsetY >= groundOffsetY && eyeVelocityY > 0) {
    eyeOffsetY = groundOffsetY;
    const impactSpeed = eyeVelocityY;
    if (impactSpeed >= EYE_STOP_VELOCITY_PX_S) {
      eyeVelocityY = -impactSpeed * EYE_BOUNCE_RESTITUTION;
      triggerEyeImpactSquash();
    } else {
      eyeVelocityY = 0;
      renderEyeDropPosition();
      eyePhysicsFrame = null;
      eyeLastFrameTime = null;
      eyes.classList.remove('is-airborne');
      return;
    }
  }

  renderEyeDropPosition();
  eyePhysicsFrame = requestAnimationFrame(stepEyePhysics);
}

// Starts the physics loop from the current offset and velocity.
function startEyePhysicsLoop() {
  if (eyePhysicsFrame !== null) return;
  eyes.classList.add('is-detached', 'is-airborne');
  eyeLastFrameTime = null;
  eyePhysicsFrame = requestAnimationFrame(stepEyePhysics);
}

// On eyes click, detach them to fall solidly onto the invisible platform at line 4069
// with a kick-jump bounce; clicking them again while resting gives them another little hop.
eyes.addEventListener('click', () => {
  if (eyesAreTraveling || eyePhysicsFrame !== null) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    eyesAreDetached = true;
    eyes.classList.add('is-detached');
    eyeOffsetY = computeEyeGroundOffsetY();
    renderEyeDropPosition();
    return;
  }

  if (!eyesAreDetached) {
    eyesAreDetached = true;
    eyeVelocityY = 0;
  } else {
    // Already resting on the invisible ground: kick upward for a playful hop and land again.
    eyeVelocityY = -EYE_CLICK_HOP_VELOCITY_PX_S;
  }
  startEyePhysicsLoop();
});

// Shows the alert at the bottom of the page for COPY_TOAST_MS. `isError` swaps
// the green check for a red warning so a failed copy doesn't look like a success.
function showCopyToast(title, detail, isError) {
  copyToastTitle.textContent = title;
  copyToastDetail.textContent = detail;
  copyToast.classList.toggle('is-error', isError);
  copyToast.classList.add('is-visible');
  clearTimeout(copyToastTimer);
  copyToastTimer = setTimeout(() => copyToast.classList.remove('is-visible'), COPY_TOAST_MS);
}

// Copy the address shown on the button to the clipboard and tell the visitor.
// If the browser refuses (insecure context, blocked permission), the alert still
// shows the address so it can be copied by hand.
copyEmailButton.addEventListener('click', async () => {
  const address = copyEmailButton.textContent.trim();
  // Hide the "Click to copy" tooltip until the pointer leaves, so it doesn't sit beside the alert.
  copyEmailButton.classList.add('is-copied');
  try {
    await navigator.clipboard.writeText(address);
    showCopyToast('Email address copied', address, false);
  } catch {
    showCopyToast('Could not copy automatically', address, true);
  }
});

// Bring the tooltip back once the pointer or keyboard focus has left the button.
['mouseleave', 'blur'].forEach((eventName) => {
  copyEmailButton.addEventListener(eventName, () => copyEmailButton.classList.remove('is-copied'));
});

// Resets the HUD sequence back to its idle placeholder and clears the active cell highlight.
function resetGridHud() {
  gridLastCellKey = null;
  gridCellHighlight.classList.remove('is-active');
  gridHudSequence.innerHTML = '<span class="grid-hud-empty">—</span>';
  gridHudCoords.textContent = '';
}

// Appends a newly hovered cell's sequential grid number onto the HUD, keeping only the latest items.
function appendGridHudNumber(cellNumber, col, row) {
  const placeholder = gridHudSequence.querySelector('.grid-hud-empty');
  if (placeholder) placeholder.remove();

  const item = document.createElement('span');
  item.className = 'grid-hud-number';
  item.textContent = String(cellNumber);
  gridHudSequence.appendChild(item);

  // Trim the oldest entry once the sequence exceeds the HUD's visible capacity.
  while (gridHudSequence.children.length > GRID_HUD_MAX_ITEMS) {
    gridHudSequence.firstElementChild.remove();
  }

  // Show 1-based column and row indices alongside the sequential cell number.
  gridHudCoords.textContent = `${col + 1},${row + 1}`;
}

// Maps viewport pointer coordinates to a grid cell, snaps the highlight onto it,
// and streams its sequential 1-based row-major index into the HUD when entering a new cell.
function updateGridHover(clientX, clientY) {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
  if (clientX < 0 || clientY < 0 || clientX >= viewportWidth || clientY >= viewportHeight) return;

  const col = Math.floor(clientX / GRID_CELL_PX);
  const row = Math.floor(clientY / GRID_CELL_PX);

  const cellKey = `${col},${row}`;
  if (cellKey === gridLastCellKey) return;
  gridLastCellKey = cellKey;

  gridCellHighlight.style.transform = `translate(${col * GRID_CELL_PX}px, ${row * GRID_CELL_PX}px)`;
  gridCellHighlight.classList.add('is-active');

  const cols = Math.max(1, Math.ceil(viewportWidth / GRID_CELL_PX));
  const cellNumber = row * cols + col + 1;
  appendGridHudNumber(cellNumber, col, row);
}

// Shows or hides the background grid overlay and its HUD.
function setGridVisible(visible) {
  gridIsVisible = visible;
  gridOverlay.classList.toggle('is-visible', visible);
  gridHud.classList.toggle('is-visible', visible);

  if (!visible) {
    resetGridHud();
    return;
  }

  // If the pointer is already inside the viewport, immediately highlight the cell under it.
  if (gridLastPointer) {
    updateGridHover(gridLastPointer.x, gridLastPointer.y);
  }
}

// Toggle the background grid on "g" key press (and allow Escape to dismiss it).
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;

  const target = event.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
    return;
  }

  if (event.key.toLowerCase() === 'g') {
    setGridVisible(!gridIsVisible);
  } else if (event.key === 'Escape' && gridIsVisible) {
    setGridVisible(false);
  }
});

// Clear the cached pointer and cell highlight when the cursor leaves the browser viewport.
document.addEventListener('mouseleave', () => {
  gridLastPointer = null;
  gridLastCellKey = null;
  gridCellHighlight.classList.remove('is-active');
});

// Clear the cached cell key on viewport resize since column count changes cell numbering,
// and keep detached eyes resting on the updated platform row.
window.addEventListener('resize', () => {
  if (eyesAreDetached && !eyesAreTraveling && eyePhysicsFrame === null) {
    eyeOffsetY = computeEyeGroundOffsetY();
    renderEyeDropPosition();
  }
  if (!gridIsVisible) return;
  gridLastCellKey = null;
  gridCellHighlight.classList.remove('is-active');
});
