// Lets the visitor override this course's status (done / planned / in
// progress) and persists the choice in localStorage, under the same key
// convention the courses list reads from: 'course-status:<folder-name>'.
// Also lets them bookmark individual steps, stored under the shared
// 'python-bookmarks' key that the bookmarks page (../bookmarks/) reads and
// manages.

const STORAGE_KEY = 'course-status:000-coin-catcher-pygame-to-html';
const DEFAULT_STATUS = 'inprogress';

const COURSE_ID = '000-coin-catcher-pygame-to-html';
const COURSE_NAME = 'Coin Catcher in Pygame (Compile to HTML with Pygbag)';
const BOOKMARKS_KEY = 'python-bookmarks';

const STATUS_LABEL = { completed: 'Completed', inprogress: 'In progress', planned: 'Planned' };
const STATUS_CLASS = { completed: 'status-completed', inprogress: 'status-inprogress', planned: 'status-planned' };

const statusBadge = document.getElementById('statusBadge');
const markDoneBtn = document.getElementById('markDone');
const markPlannedBtn = document.getElementById('markPlanned');
const markInProgressBtn = document.getElementById('markInProgress');

// Read the stored status override, falling back to DEFAULT_STATUS.
function getStatus() {
  return localStorage.getItem(STORAGE_KEY) || DEFAULT_STATUS;
}

// Update the status badge and active button highlight to match current state.
function render() {
  const status = getStatus();
  statusBadge.textContent = STATUS_LABEL[status];
  statusBadge.className = `badge ${STATUS_CLASS[status]}`;
  markDoneBtn.classList.toggle('active', status === 'completed');
  markPlannedBtn.classList.toggle('active', status === 'planned');
  markInProgressBtn.classList.toggle('active', status === 'inprogress');
}

// Save a new status to localStorage and refresh the UI.
function setStatus(status) {
  localStorage.setItem(STORAGE_KEY, status);
  render();
}

markDoneBtn.addEventListener('click', () => setStatus('completed'));
markPlannedBtn.addEventListener('click', () => setStatus('planned'));
markInProgressBtn.addEventListener('click', () => setStatus('inprogress'));

render();

// Read the shared Python bookmarks array, tolerating missing or corrupt JSON.
function readBookmarks() {
  try {
    return JSON.parse(localStorage.getItem(BOOKMARKS_KEY)) || [];
  } catch {
    return [];
  }
}

// Persist the full bookmarks array back to localStorage.
function writeBookmarks(bookmarks) {
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
}

// Toggle a step's bookmark entry and repaint its star button.
function toggleBookmark(btn) {
  const stepId = btn.dataset.step;
  const bookmarks = readBookmarks();
  const idx = bookmarks.findIndex(b => b.courseId === COURSE_ID && b.stepId === stepId);

  if (idx >= 0) {
    bookmarks.splice(idx, 1);
  } else {
    bookmarks.push({ courseId: COURSE_ID, courseName: COURSE_NAME, stepId, stepTitle: btn.dataset.title, savedAt: Date.now() });
  }
  writeBookmarks(bookmarks);
  paintBookmarkButton(btn, idx < 0);
}

// Set the star glyph and active CSS class for a bookmark button.
function paintBookmarkButton(btn, isBookmarked) {
  btn.classList.toggle('bookmarked', isBookmarked);
  btn.textContent = isBookmarked ? '★' : '☆';
}

const bookmarkButtons = document.querySelectorAll('.bookmark-btn');
const bookmarks = readBookmarks();

bookmarkButtons.forEach(btn => {
  const marked = bookmarks.some(b => b.courseId === COURSE_ID && b.stepId === btn.dataset.step);
  paintBookmarkButton(btn, marked);
  btn.addEventListener('click', () => toggleBookmark(btn));
});

// On load, jump straight to the most recently bookmarked step in this
// course (unless a hash target was explicitly linked), so returning
// students land right back where they left off.
const myBookmarks = bookmarks.filter(b => b.courseId === COURSE_ID);
if (myBookmarks.length && !window.location.hash) {
  const latest = myBookmarks.reduce((a, b) => (b.savedAt > a.savedAt ? b : a));
  const target = document.getElementById(latest.stepId);
  if (target) target.scrollIntoView({ behavior: 'auto', block: 'start' });
}
