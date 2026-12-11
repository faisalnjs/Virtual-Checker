/* eslint-disable no-unused-vars */
/* eslint-disable no-unreachable */
/* eslint-disable no-inner-declarations */
import * as ui from "/src/modules/ui.js";
import storage from "/src/modules/storage.js";
import * as time from "/src/modules/time.js";
import * as auth from "/src/modules/auth.js";
import island from "/src/modules/island.js";
import * as themes from "/src/themes/themes.js";
import { getExtendedPeriod } from "/src/periods/periods";
import { convertLatexToMarkup, renderMathInElement } from "mathlive";
import { createSwapy } from "swapy";
import Quill from "quill";
import "faz-quill-emoji/autoregister";
import * as draw from '/src/modules/admin-draw.js';

const domain = ((window.location.hostname.search('check') != -1) || (window.location.hostname.search('127') != -1)) ? `https://${(window.location.hostname.search('beta') != -1) ? 'beta.' : ''}api.check.vssfalcons.com` : `http://${document.domain}:5000`;
const HTTPSockServerDomain = ((window.location.hostname.search('check') != -1) || (window.location.hostname.search('127') != -1)) ? `https://${(window.location.hostname.search('beta') != -1) ? 'beta.' : ''}ws.api.check.vssfalcons.com` : `http://${document.domain}:1234`;
if (window.location.pathname.split('?')[0].endsWith('/admin')) window.location.pathname = '/admin/';
const params = Object.fromEntries((new URL(location)).searchParams);

var archiveTypeSelected = null;
var courses = [];
var segments = [];
var questions = [];
var answers = [];
var responses = [];
var formData = new FormData();
var polling = false;
var active = false;
var timestamps = false;
var speed = false;
var expandedReports = [];
var loadedSegment = null;
var loadedSegmentEditor = false;
var loadedSegmentCreator = false;
var noReloadCourse = false;
var logs = [];
var renderedEditors = {};
var rosters = [];
var aiInfo = {};
var settings = [];
var lastMarkedQuestion = {};
var pagination = {
  awaitingResponses: { page: 0, perPage: 25 },
  responses: { page: 0, perPage: 25 },
  questions: { page: 0, perPage: 25 },
};
var questionsToDelete = [];
var keepSegment = null;
var fromAwaitingScoring = false;
var actionRefreshes = false;

var draggableQuestionList = null;
var draggableSegmentReorder = null;

try {
  async function init() {
    if (!storage.get("usr") || !storage.get("pwd")) return auth.admin(init);
    if (document.querySelector('[data-logout]')) document.querySelector('[data-logout]').addEventListener('click', () => auth.logout(init));

    formData = new FormData();

    // Show clear data fix guide
    // if (storage.get("created")) {
    //   document.querySelector(`[data-modal-view="clear-data-fix"]`).remove();
    // } else {
    //   storage.set("created", Date.now());
    // }

    function getAdminFields() {
      // switch ((window.location.pathname.split('/admin/')[1] || '').split('?')[0].split('/')[0]) {
      //   case 'editor':
      //     return ["courses", "segments", "questions", "answers", "settings"];
      //   case 'users':
      //     return ["users", "courses", "settings"];
      //   case 'logs':
      //     return ["logs", "settings", "ai"];
      //   case 'backups':
      //     return ["backups", "settings"];
      //   case 'passwords':
      //     return ["passwords", "settings"];
      //   case 'questions':
      //     return ["questions", "answers", "segments", "courses", "settings"];
      //   case 'responses':
      //     return ["responses", "courses", "segments", "questions", "answers", "settings"];
      //   case 'reports':
      //     return ["responses", "courses", "segments", "questions", "settings"];
      //   case 'archive':
      //     return ["archive", "settings"];
      //   case 'courses':
      //     return ["courses", "segments", "rosters", "settings"];
      //   case 'upload':
      //     return ["courses", "settings"];
      //   default:
      //     return ["courses", "segments", "questions", "settings", "ai"];
      // }
      switch ((window.location.pathname.split('/admin/')[1] || '').split('?')[0].split('/')[0]) {
        case 'archive':
          return ["courses", "segments", "questions", "users", "logs", "ai", "passwords", "backups", "rosters", "answers", "responses", "settings", "archive"];
        default:
          return ["courses", "segments", "questions", "users", "logs", "ai", "passwords", "backups", "rosters", "answers", "responses", "settings"];
      }
    }

    if (!(await auth.bulkLoad(getAdminFields(), storage.get("usr"), storage.get("pwd"), true, false, () => {
      auth.admin(init);
      pollingOff();
    }))) return;
    await storage.idbReady;
    const bulkLoad = (await storage.idbGet('adminCache')) || storage.get("adminCache") || {};
    courses = bulkLoad.courses || [];
    segments = bulkLoad.segments || [];
    questions = bulkLoad.questions || [];
    var users = bulkLoad.users || [];
    logs = bulkLoad.logs || [];
    aiInfo = bulkLoad.ai || {};
    var passwords = bulkLoad.passwords || [];
    var backups = bulkLoad.backups || [];
    var archive = bulkLoad.archive || {};
    rosters = bulkLoad.rosters || [];
    answers = bulkLoad.answers || [];
    responses = bulkLoad.responses || [];
    settings = bulkLoad.settings || {};
    if (document.querySelector('.users')) {
      if (document.getElementById('add-user-button')) document.getElementById('add-user-button').addEventListener('click', addUserModal);
      document.querySelector('.users').innerHTML = '<div class="row header"><span>User</span><span>Role</span><span>Partial Access</span><span>Full Access</span><span>Anonymous</span><span>Actions</span></div>';
      if (users.length > 0) {
        document.getElementById('no-users').setAttribute('hidden', '');
        document.querySelector('.users').removeAttribute('hidden');
      } else {
        document.getElementById('no-users').removeAttribute('hidden');
        document.querySelector('.users').setAttribute('hidden', '');
      }
      users = users.sort((a, b) => {
        const roleA = a.role.toLowerCase();
        const roleB = b.role.toLowerCase();
        if (roleA < roleB) return -1;
        if (roleA > roleB) return 1;
        return a.username.localeCompare(b.username);
      });
      users.forEach(user => {
        document.querySelector('.users').innerHTML += `<div class="enhanced-item" data-record-id="${user.username}">
              <span class="username">${user.username}</span>
              <span class="role">${user.role}</span>
              <span class="partialAccessCourses">${JSON.stringify(user.main_courses)}</span>
              <span class="fullAccessCourses">${JSON.stringify(user.access_courses)}</span>
              <span class="anonymousResponses">${user.anonymous_responses ? '<i class="bi bi-check-lg"></i>' : ''}</span>
              <span class="actions">
                <button class="icon" data-edit-user tooltip="Edit User">
                  <i class="bi bi-pencil"></i>
                </button>
                <button class="icon" data-delete-user tooltip="Delete User">
                  <i class="bi bi-trash"></i>
                </button>
              </span>
            </div>`;
      });
      document.querySelectorAll('[data-edit-user]').forEach(button => button.addEventListener('click', editUserModal));
      document.querySelectorAll('[data-delete-user]').forEach(button => button.addEventListener('click', deleteUserModal));
      ui.stopLoader();
      active = true;
    }
    if (document.querySelector('.logs')) {
      if (document.getElementById('clear-logs')) document.getElementById('clear-logs').addEventListener('click', clearLogsModal);
      if (document.getElementById("filter-logs-by-username-input")) document.getElementById("filter-logs-by-username-input").addEventListener("input", updateLogs);
      if (document.getElementById("filter-logs-by-action-input")) document.getElementById("filter-logs-by-action-input").addEventListener("input", updateLogs);
      if (document.getElementById("filter-logs-by-type")) document.getElementById("filter-logs-by-type").addEventListener("input", updateLogs);
      updateLogs();
      ui.stopLoader();
      active = true;
    }
    if (document.querySelector('.ai-manager')) {
      updateAISettings();
      ui.stopLoader();
      active = true;
    }
    if (document.querySelector('.passwords')) {
      if (document.getElementById('remove-passwords')) document.getElementById('remove-passwords').addEventListener('click', removePasswordsModal);
      document.querySelector('.passwords').innerHTML = '<div class="row header"><span>Seat Code</span><span>Saved Settings</span><span>Actions</span></div>';
      if (passwords.length > 0) {
        document.getElementById('no-passwords').setAttribute('hidden', '');
        document.querySelector('.passwords').removeAttribute('hidden');
      } else {
        document.getElementById('no-passwords').removeAttribute('hidden');
        document.querySelector('.passwords').setAttribute('hidden', '');
      }
      passwords = passwords.sort((a, b) => a.seatCode - b.seatCode);
      passwords.forEach(password => {
        document.querySelector('.passwords').innerHTML += `<div class="enhanced-item" data-record-id="${password.seatCode}">
              <span class="seatCode">${password.seatCode}</span>
              <span class="settings">${(password.settings !== '{}') ? '<i class="bi bi-check-lg"></i>' : ''}</span>
              <span class="actions">
                <button class="icon" data-reset-password tooltip="Reset Password">
                  <i class="bi bi-key"></i>
                </button>
                <button class="icon" data-remove-password tooltip="Remove Password">
                  <i class="bi bi-trash"></i>
                </button>
              </span>
            </div>`;
      });
      document.querySelectorAll('[data-reset-password]').forEach(button => button.addEventListener('click', resetPasswordModal));
      document.querySelectorAll('[data-remove-password]').forEach(button => button.addEventListener('click', removePasswordModal));
      [...document.querySelectorAll('#rotate-period-input option')].filter(option => Number(option.value)).forEach(option => {
        option.textContent = `${option.value} - ${courses.find(course => JSON.parse(course.periods).includes(Number(option.value)))?.name || 'No Course'}`;
      });
      ui.stopLoader();
      active = true;
    }
    if (document.querySelector('.backups')) {
      if (document.getElementById('create-backup-button')) document.getElementById('create-backup-button').addEventListener('click', createBackupModal);
      document.querySelector('.backups').innerHTML = '<div></div><div class="row header"><span>Name</span><span>Type</span><span>Modified</span><span>Size</span><span>Actions</span></div>';
      if (backups.length > 0) {
        document.getElementById('no-backups').setAttribute('hidden', '');
        document.querySelector('.backups').removeAttribute('hidden');
      } else {
        document.getElementById('no-backups').removeAttribute('hidden');
        document.querySelector('.backups').setAttribute('hidden', '');
      }
      backups = backups.sort((a, b) => new Date(b.modified) - new Date(a.modified));
      function humanReadableFileSize(size) {
        const units = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
        let unitIndex = 0;
        while (size >= 1024 && unitIndex < units.length - 1) {
          size /= 1024;
          unitIndex++;
        }
        return `${size.toFixed(2)} ${units[unitIndex]}`;
      }
      backups.forEach(backup => {
        document.querySelector('.backups').innerHTML += `<div class="enhanced-item" data-record-id="${backup.full_url}">
              <span class="file_name">${backup.file_name.split('.')[0]}</span>
              <span class="type"><code>${backup.file_name.split('.')[1].toUpperCase()}</code></span>
              <span class="modified">${time.unixToString(backup.modified)}</span>
              <span class="size">${humanReadableFileSize(backup.size)}</span>
              <span class="actions">
                <button class="icon" data-download-backup tooltip="Download Backup (${backup.file_name.split('.')[1].toUpperCase()})">
                  <i class="bi bi-download"></i>
                </button>
                <button class="icon" data-delete-backup tooltip="Delete Backup">
                  <i class="bi bi-trash"></i>
                </button>
              </span>
            </div>`;
      });
      document.querySelector('.backups').innerHTML += `<button id="delete-backups-button">Delete All Backups</button>`;
      document.querySelectorAll('[data-download-backup]').forEach(button => button.addEventListener('click', downloadBackupModal));
      document.querySelectorAll('[data-delete-backup]').forEach(button => button.addEventListener('click', deleteBackupModal));
      document.getElementById('delete-backups-button').addEventListener('click', deleteBackupsModal);
      ui.stopLoader();
      active = true;
    }
    if (document.querySelector('.archives')) {
      archiveType("courses");
      document.getElementById("archive-type-selector").addEventListener("input", (e) => {
        const mode = e.detail;
        archiveType(mode);
      });
      courses = archive.courses;
      segments = archive.segments;
      questions = archive.questions;
      responses = archive.responses;
      updateCourses();
      updateSegments();
      updateQuestions();
      updateResponses();
      document.querySelector('#archive-type-selector [aria-selected="true"]')?.click();
      ui.stopLoader();
      active = true;
    }
    await auth.loadAdminSettings(courses)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    if (document.querySelector('.users')) {
      ui.reloadUnsavedInputs();
      return;
    }
    if (document.querySelector(".course-period-input") && !loadedSegmentEditor && !loadedSegmentCreator && !noReloadCourse) {
      document.querySelector(".course-period-input").innerHTML = "";
      courses.sort((a, b) => a.id - b.id).forEach(course => {
        var coursePeriods = JSON.parse(course.periods);
        const option = document.createElement("option");
        option.value = course.id;
        option.innerHTML = document.querySelector(".course-input") ? course.name : `${course.name}${(coursePeriods.length > 0) ? ` (Period${(coursePeriods.length > 1) ? 's' : ''} ${coursePeriods.join(', ')})` : ''}`;
        document.querySelector(".course-period-input").appendChild(option);
      });
      const course = courses.find(c => String(c.id) === document.querySelector(".course-period-input").value);
      if (document.querySelector(".course-input") && course) document.querySelector(".course-input").value = course.name;
    }
    if (document.getElementById("export-report-course")) updateExportReportCourses();
    document.querySelector(".course-period-input")?.addEventListener("change", updateResponses);
    document.querySelector(".filter-segment-input")?.addEventListener("change", updateResponses);
    document.querySelector(".filter-question-input")?.addEventListener("input", updateResponses);
    document.querySelector(".filter-seat-input")?.addEventListener("input", updateResponses);
    document.querySelector(".sort-responses-input")?.addEventListener("change", updateResponses);
    document.querySelector(".course-period-input")?.addEventListener("change", updateSegments);
    document.querySelector(".filter-segment-input")?.addEventListener("change", updateSegments);
    document.querySelector(".filter-question-input")?.addEventListener("input", updateSegments);
    document.querySelector(".filter-seat-input")?.addEventListener("input", updateSegments);
    document.querySelector(".course-period-input")?.addEventListener("change", updateQuestionReports);
    document.querySelector(".filter-segment-input")?.addEventListener("change", updateQuestionReports);
    document.querySelector(".filter-question-input")?.addEventListener("input", updateQuestionReports);
    document.querySelector(".filter-seat-input")?.addEventListener("input", updateQuestionReports);
    document.querySelector(".filter-segment-input")?.addEventListener("change", updateQuestions);
    document.querySelector(".course-period-input")?.addEventListener("input", updateCourses);
    if (document.getElementById("export-responses-course")) updateExportResponsesCourses();
    if (document.querySelector(".course-reorder .reorder") && !loadedSegmentEditor && !loadedSegmentCreator && !noReloadCourse) {
      document.querySelector(".course-reorder .reorder").innerHTML = "";
      for (let i = 1; i < 10; i++) {
        const elem = document.createElement("div");
        elem.classList = "button-grid inputs";
        elem.style = "flex-wrap: nowrap !important;";
        var periodCourse = courses.find(course => JSON.parse(course.periods).includes(i));
        var periodCourseId = periodCourse ? periodCourse?.id : null;
        var coursesSelectorString = "";
        courses.sort((a, b) => a.id - b.id).forEach(course => {
          coursesSelectorString += `<option value="${course.id}" ${(periodCourseId === course.id) ? 'selected' : ''}>${course.name}</option>`;
        });
        var periodLocked = periodCourse ? JSON.parse(periodCourse.registration_locked || '[]').includes(i) : false;
        elem.innerHTML = `<input type="text" autocomplete="off" data-period="${i}" class="small" value="Period ${i}" disabled /><select class="period-course-selector" value="${periodCourse ? periodCourseId : ''}"><option value="" ${periodCourse ? '' : 'selected'}></option>${coursesSelectorString}</select>${rosters.find(roster => String(roster.period) === String(i)) ? '<button class="fit" style="min-width: 126px !important;" data-view-roster>View Roster</button>' : '<button class="fit" style="min-width: 126px !important;" data-upload-roster>Upload Roster</button>'}<button square tooltip="Toggle Registration" data-restrict-registration><i class="bi bi-lock" ${periodLocked ? '' : 'hidden'}></i><i class="bi bi-unlock" ${periodLocked ? 'hidden' : ''}></i></button>`;
        document.querySelector(".course-reorder .reorder").appendChild(elem);
      }
      document.querySelectorAll("[data-view-roster]").forEach(a => a.addEventListener("click", viewRoster));
      document.querySelectorAll("[data-upload-roster]").forEach(a => a.addEventListener("click", uploadRoster));
      document.querySelectorAll("[data-restrict-registration]").forEach(a => a.addEventListener("click", () => {
        for (let child of a.children) child.toggleAttribute('hidden');
      }));
    }
    if (document.querySelector(".course-period-input") && !loadedSegmentEditor && !loadedSegmentCreator && !noReloadCourse) updateSegments();
    if (document.querySelector(".filter-segment-input")) updateCourses();
    if (document.querySelector(".speed-mode-segments")) updateSpeedModeSegments();
    if (window.location.pathname.split('/admin/')[1] === 'editor') loadSegmentEditor();
    if (document.getElementById("add-question-input")) {
      document.getElementById("add-question-input").innerHTML = '';
      questions.sort((a, b) => a.id - b.id).forEach(question => {
        if (document.querySelector(`#question-list .question:has(input[data-question-id="${question.id}"])`)) return;
        const option = document.createElement("option");
        option.value = question.id;
        option.innerHTML = `ID ${question.id} #${question.number} - ${question.question}`;
        document.getElementById("add-question-input").appendChild(option);
      });
      if (questions.length === 0) document.getElementById("add-existing-question-button").disabled = true;
    }
    if (document.querySelector(".speed-mode-starting-question")) updateSpeedModeStartingQuestion();
    if (document.querySelector('.questions.section')) {
      await updateQuestions()
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ admin.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      if (params?.question) toggleQuestion(null, params.question);
    }
    if (document.querySelector(".course-period-input") && !loadedSegmentEditor && !noReloadCourse) {
      document.querySelector(".course-period-input").value = (storage.get('period') && courses.find(c => String(c.id) === String(storage.get('period')))) ? storage.get('period') : (((ui.defaultCourse !== null) && courses.find(c => String(c.id) === String(ui.defaultCourse))) ? ui.defaultCourse : courses.find(c => responses.some(r => JSON.parse(c.periods).includes(Number(String(r.seatCode)[0])))) ? courses.find(c => responses.some(r => JSON.parse(c.periods).includes(Number(String(r.seatCode)[0])))).id : courses.sort((a, b) => a.id - b.id)[0]?.id);
      if (document.getElementById("export-report-course")) document.getElementById("export-report-course").value = (storage.get('period') && courses.find(c => String(c.id) === String(storage.get('period')))) ? storage.get('period') : (((ui.defaultCourse !== null) && courses.find(c => String(c.id) === String(ui.defaultCourse))) ? ui.defaultCourse : courses.find(c => responses.some(r => JSON.parse(c.periods).includes(Number(String(r.seatCode)[0])))) ? courses.find(c => responses.some(r => JSON.parse(c.periods).includes(Number(String(r.seatCode)[0])))).id : courses.sort((a, b) => a.id - b.id)[0]?.id);
    }
    if ((document.querySelector(".course-period-input") && !loadedSegmentEditor && !loadedSegmentCreator && !noReloadCourse) || noReloadCourse) await updateResponses();
    if (document.querySelector('.segment-reports')) updateSegments();
    if (document.querySelector('.question-reports')) updateQuestionReports();
    if (document.querySelector(".period-input")) courses.flatMap(course => JSON.parse(course.periods).map(period => { return { period, name: course.name } })).sort((a, b) => a.period - b.period).forEach(coursePeriod => {
      document.querySelector(".period-input").innerHTML += `<option value="${coursePeriod.period}">Period ${coursePeriod.period} - ${coursePeriod.name}</option>`;
    });
    if (document.getElementById('live-drawing-periods')) {
      var currentPeriod = getExtendedPeriod();
      if ((currentPeriod != -1) && courses.flatMap(course => JSON.parse(course.periods).map(period => { return { period, name: course.name } })).some(coursePeriod => coursePeriod.period === (currentPeriod + 1))) document.querySelector(".period-input").value = getExtendedPeriod() + 1;
      document.querySelector('[start-live-drawings]')?.addEventListener('click', () => {
        document.querySelector('[start-live-drawings]').setAttribute('hidden', '');
        document.querySelector('[start-live-drawings]').setAttribute('disabled', '');
        document.querySelector(".period-input")?.setAttribute('disabled', '');
        if (document.getElementById('hide-seat-codes')) document.getElementById('hide-seat-codes').checked = true;
        draw.connect(HTTPSockServerDomain, domain);
        ui.setUnsavedChanges(false);
      });
      document.querySelector('[stop-live-drawings]')?.addEventListener('click', () => {
        draw.close();
      });
      draw.refreshSavedLiveDrawingSessions(domain);
    }
    if (document.getElementById('saved-live-drawings') && params && params.id) {
      const sessionId = params.id;
      const savedSession = await fetch(domain + '/draw/sessions/' + sessionId + '?usr=' + encodeURIComponent(storage.get('usr')) + '&pwd=' + encodeURIComponent(storage.get('pwd')));
      const savedSessionJSON = await savedSession.json();
      document.title = `${savedSessionJSON.session.name} - Virtual Checker`;
      document.querySelector('.section h1').innerText = savedSessionJSON.session.name;
      document.querySelector(".period-input").value = savedSessionJSON.session.meta.period;
      draw.liveDrawingSessions[sessionId] = savedSessionJSON.session;
      savedSessionJSON.session.strokes.forEach(session => {
        draw.createSession({
          data: {
            meta: {
              seatCode: session.seatCode.split('::')[1],
              source: session.seatCode.split('::')[0],
            },
            strokes: session.strokes
          }
        }, session.seatCode);
      });
    }
    active = true;
    ui.stopLoader();
    if (!polling) ui.toast("Data restored.", 1000, "info", "bi bi-cloud-arrow-down");
    if (polling && (expandedReports.length > 0)) {
      expandedReports.forEach(er => {
        if (document.getElementById(er)) {
          document.getElementById(er).classList.remove('active');
          setTimeout(() => {
            document.getElementById(er).click();
          }, 1000);
        }
      });
    }
    if (document.querySelector(".course-period-input") && !loadedSegmentEditor && !loadedSegmentCreator && !noReloadCourse) {
      document.querySelectorAll('[data-remove-segment-input]').forEach(a => a.removeEventListener('click', removeSegment));
      document.querySelectorAll('[data-remove-segment-input]').forEach(a => a.addEventListener('click', removeSegment));
      if (document.querySelector(".course-input")) document.querySelector(".course-input").value = courses.find(c => String(c.id) === document.querySelector(".course-period-input").value).name;
      updateSegments();
    }
    if (document.querySelector(".sort-segments-types")) document.querySelector(".sort-segments-types").value = await getSettings('sort-segments')
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    if (document.querySelector(".filter-segment-input") && document.querySelector(".filter-question-input")) document.querySelector(".filter-segment-input").addEventListener("change", () => {
      document.querySelector(".filter-question-input").value = "";
      const event = new Event('input', { bubbles: true });
      document.querySelector(".filter-question-input").dispatchEvent(event);
    });
    if (document.querySelector(".course-period-input")) document.querySelector(".course-period-input").addEventListener("change", () => {
      storage.set('period', document.querySelector(".course-period-input").value);
      if (document.getElementById("export-report-course")) document.getElementById("export-report-course").value = document.querySelector(".course-period-input").value;
    });
    ui.reloadUnsavedInputs();
  }

  init();

  window.addEventListener('beforeunload', function (event) {
    if (!ui.unsavedChanges) return;
    const confirmationMessage = 'You have unsaved changes. Do you really want to leave?';
    event.returnValue = confirmationMessage;
    return confirmationMessage;
  });

  function escapeHTML(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  document.querySelector('[data-select-multiple]')?.addEventListener("click", toggleSelecting);
  document.querySelector('[data-delete-multiple]')?.addEventListener("click", deleteMultiple);
  document.querySelector('[data-polling]')?.addEventListener("click", togglePolling);
  document.querySelector('[data-timestamps]')?.addEventListener("click", toggleTimestamps);
  document.querySelector('[data-speed]')?.addEventListener("click", toggleSpeedMode);
  document.querySelector(".enable-speed-mode-button")?.addEventListener("click", enableSpeedMode);
  document.getElementById('sort-segments-due')?.addEventListener("click", sortSegmentsDue);
  document.getElementById('sort-segments-increasing')?.addEventListener("click", sortSegmentsIncreasing);
  document.getElementById('sort-segments-decreasing')?.addEventListener("click", sortSegmentsDecreasing);
  document.querySelector(".sort-segments-button")?.addEventListener("click", sortSegments);
  document.getElementById('hideIncorrectAttempts')?.addEventListener("change", updateSegments);
  document.getElementById('hideIncorrectAttempts')?.addEventListener("change", updateResponses);
  document.getElementById('hideIncorrectAttempts')?.addEventListener("change", updateQuestionReports);
  document.querySelector('[data-expand-reports]')?.addEventListener("click", toggleAllReports);
  document.getElementById('launch-speed-mode')?.addEventListener("click", toggleSpeedMode);
  document.getElementById('add-existing-question-button')?.addEventListener("click", addExistingQuestion);
  document.querySelector('[data-syllabus-upload]')?.addEventListener("click", renderSyllabusPond);
  document.getElementById('new-course-button')?.addEventListener("click", newCourseModal);
  document.getElementById('remove-segments-due-dates-button')?.addEventListener("click", removeAllSegmentsDueDates);
  document.querySelector('[data-clear-responses]')?.addEventListener("click", clearResponsesConfirm1);
  document.getElementById('export-report')?.addEventListener("click", exportReport);
  document.querySelector('[data-archive-course]')?.addEventListener("click", () => archiveModal('course'));
  document.querySelector('[data-archive-segment]')?.addEventListener("click", () => archiveModal('segment'));
  document.querySelector('[data-archive-multiple]')?.addEventListener("click", archiveMultipleModal);
  document.querySelector('[data-unarchive-multiple]')?.addEventListener("click", unarchiveMultipleModal);
  document.querySelector('[data-ai-grade-selected]')?.addEventListener("click", aiGradeSelected);
  document.getElementById('filter-report-responses')?.addEventListener("input", updateSegments);
  document.getElementById('filter-report-responses')?.addEventListener("input", updateResponses);
  document.getElementById('filter-report-responses')?.addEventListener("input", updateQuestionReports);
  document.getElementById('useRoster')?.addEventListener("change", updateSegments);
  document.getElementById('useRoster')?.addEventListener("change", updateResponses);
  document.getElementById('useRoster')?.addEventListener("change", updateQuestionReports);
  document.getElementById('sort-report-responses')?.addEventListener("input", updateSegments);
  document.getElementById('sort-report-responses')?.addEventListener("input", updateResponses);
  document.getElementById('sort-report-responses')?.addEventListener("input", updateQuestionReports);
  document.getElementById('hideUnanswered')?.addEventListener("input", updateSegments);
  document.getElementById('hideUnanswered')?.addEventListener("input", updateResponses);
  document.getElementById('hideUnanswered')?.addEventListener("input", updateQuestionReports);
  document.querySelector('[data-select-between]')?.addEventListener("click", selectBetween);
  document.getElementById('rotate-period')?.addEventListener("click", rotatePeriodConfirm);
  document.getElementById('export-responses')?.addEventListener("click", exportResponses);
  document.querySelector('[data-clicker-announcement-image-upload]')?.addEventListener("click", () => renderAnnouncementPond('clicker'));
  document.querySelector('[data-checker-announcement-image-upload]')?.addEventListener("click", () => renderAnnouncementPond('checker'));
  document.querySelector('[data-clicker-announcement-clear]')?.addEventListener("click", () => clearAnnouncement('clicker'));
  document.querySelector('[data-checker-announcement-clear]')?.addEventListener("click", () => clearAnnouncement('checker'));
  document.querySelector('[data-action-refreshes]')?.addEventListener("click", toggleActionRefreshes);
  document.querySelector('[data-refresh-responses]')?.addEventListener("click", init);
  document.querySelectorAll('.previous-page-button').forEach(a => a.addEventListener("click", () => previousPage(a)));
  document.querySelectorAll('.next-page-button').forEach(a => a.addEventListener("click", () => nextPage(a)));
  document.querySelectorAll('.first-page-button').forEach(a => a.addEventListener("click", () => firstPage(a)));
  document.querySelectorAll('.last-page-button').forEach(a => a.addEventListener("click", () => lastPage(a)));
  document.querySelector('[data-recordings]')?.addEventListener("click", manageClassRecordings);
  document.querySelector('[data-recordings-flow]')?.addEventListener("click", downloadPowerAutomateFlow);

  function toggleSelecting() {
    if (!active) return;
    if (document.querySelector('.segments .section')) document.querySelector('.segments .section').classList.toggle('selecting');
    if (document.querySelector('.questions .section')) document.querySelector('.questions .section').classList.toggle('selecting');
    if (document.querySelector('.responses .section')) document.querySelector('.responses .section').classList.toggle('selecting');
    if (document.querySelector('.awaitingResponses .section')) document.querySelector('.awaitingResponses .section').classList.toggle('selecting');
    if (document.querySelector('.trendingResponses .section')) document.querySelector('.trendingResponses .section').classList.toggle('selecting');
    document.querySelectorAll('.archives .section').forEach(a => a.classList.toggle('selecting'));
  }

  function removeSelecting() {
    if (!active) return;
    if (document.querySelector('.segments .section')) document.querySelector('.segments .section').classList.remove('selecting');
    if (document.querySelector('.questions .section')) document.querySelector('.questions .section').classList.remove('selecting');
    if (document.querySelector('.responses .section')) document.querySelector('.responses .section').classList.remove('selecting');
    if (document.querySelector('.awaitingResponses .section')) document.querySelector('.awaitingResponses .section').classList.remove('selecting');
    if (document.querySelector('.trendingResponses .section')) document.querySelector('.trendingResponses .section').classList.remove('selecting');
    document.querySelectorAll('.archives .section').forEach(a => a.classList.toggle('selecting'));
  }

  function deleteMultiple() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    document.querySelectorAll('.selected').forEach(e => e.remove());
  }

  function toggleSelected() {
    if (!active) return;
    if (this.parentElement.parentElement.classList.contains('selecting')) {
      this.parentElement.classList.toggle('selected');
    } else {
      this.parentElement.parentElement.classList.toggle('selected');
    }
  }

  function removeAllSelected() {
    if (!active) return;
    document.querySelectorAll('.selected').forEach(e => e.classList.remove('.selected'));
  }

  function togglePolling() {
    if (!active) return;
    if (polling) {
      polling = false;
      document.querySelector('[data-polling] .bi-skip-forward-circle').style.display = "block";
      document.querySelector('[data-polling] .bi-stop-circle-fill').style.display = "none";
    } else {
      polling = true;
      document.querySelector('[data-polling] .bi-skip-forward-circle').style.display = "none";
      document.querySelector('[data-polling] .bi-stop-circle-fill').style.display = "block";
      let pollingInterval = setInterval(() => {
        if (!polling) {
          clearInterval(pollingInterval);
        } else {
          init();
        }
      }, 5000);
    }
  }

  function pollingOff() {
    if (!active) return;
    if (!document.querySelector('[data-polling]')) return;
    polling = false;
    document.querySelector('[data-polling] .bi-skip-forward-circle').style.display = "block";
    document.querySelector('[data-polling] .bi-stop-circle-fill').style.display = "none";
  }

  function toggleTimestamps() {
    if (!active) return;
    if (timestamps) {
      timestamps = false;
      document.querySelector('[data-timestamps] .bi-clock').style.display = "block";
      document.querySelector('[data-timestamps] .bi-clock-fill').style.display = "none";
      document.querySelector('.checker').classList.remove('timestamps');
    } else {
      timestamps = true;
      document.querySelector('[data-timestamps] .bi-clock').style.display = "none";
      document.querySelector('[data-timestamps] .bi-clock-fill').style.display = "block";
      document.querySelector('.checker').classList.add('timestamps');
    }
  }

  function updateCourses() {
    if (document.querySelector(".filter-segment-input")) {
      document.querySelector(".filter-segment-input").innerHTML = '<option value="" selected>#</option>';
      var filteredSegments = segments;
      const course = courses.find(c => document.querySelector(".course-period-input") ? (String(c.id) === document.querySelector(".course-period-input").value) : null);
      if (course) filteredSegments = filteredSegments.filter(segment => String(segment.course) === String(course.id));
      filteredSegments.forEach(segment => {
        document.querySelector(".filter-segment-input").innerHTML += `<option value="${segment.id}" ${(params?.segment === String(segment.id)) ? 'selected' : ''}>${segment.number} - ${segment.name}${segment.due ? ` (Due ${new Date(`${segment.due}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })})` : ''}</option>`;
      });
      if (keepSegment) document.querySelector(".filter-segment-input").value = keepSegment;
      keepSegment = null;
    }
    const coursesArchiveTab = document.querySelector('[data-archive-type="courses"]');
    if (coursesArchiveTab) {
      const coursesArchives = coursesArchiveTab.querySelector('.archives');
      const coursesArchivesList = coursesArchives.querySelector('.section');
      if (courses.length > 0) {
        coursesArchiveTab.querySelector('.no-archive').setAttribute('hidden', '');
        coursesArchives.removeAttribute('hidden');
      } else {
        coursesArchiveTab.querySelector('.no-archive').removeAttribute('hidden');
        coursesArchives.setAttribute('hidden', '');
      }
      coursesArchivesList.innerHTML = '';
      courses.sort((a, b) => a.id - b.id).forEach(course => {
        var buttonGrid = document.createElement('div');
        buttonGrid.className = "button-grid inputs";
        buttonGrid.setAttribute('archive-type', 'course');
        buttonGrid.dataset.archiveId = course.id;
        buttonGrid.innerHTML = `<button square data-select tooltip="Select Item"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button>
        <div class="input-group rsmall">
          <div class="question-container space">
            <input type="text" class="course-id-input" value="${course.id}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="question-container space">
            <input type="text" class="course-name-input" value="${course.name}" disabled />
          </div>
        </div>
        <div class="input-group small">
          <div class="question-container space">
            <input type="text" class="course-periods-input" value="${JSON.parse(course.periods).join(', ')}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="question-container space">
            <input type="text" class="course-syllabus-input" value="${course.syllabus || ''}" disabled />
          </div>
        </div>
        <button square data-restore-item tooltip="Restore Item"><i class="bi bi-arrow-counterclockwise"></i></button>`;
        coursesArchivesList.appendChild(buttonGrid);
      });
      coursesArchivesList.querySelectorAll('[data-restore-item]').forEach(item => item.addEventListener('click', unarchiveModal));
    }
    if (document.getElementById("export-report-course")) updateExportReportCourses();
  }

  function updateSegments() {
    expandedReports = [];
    document.querySelectorAll('.detailed-report.active').forEach(dr => expandedReports.push(dr.id));
    const course = courses.find(c => document.querySelector(".course-period-input") ? (String(c.id) === document.querySelector(".course-period-input").value) : null);
    if (document.querySelector(".course-input") && course) document.querySelector(".course-input").value = course.name;
    document.querySelector('[data-clicker-announcement-image-upload]')?.setAttribute('hidden', '');
    document.querySelector('[data-clicker-announcement-image-remove]')?.setAttribute('hidden', '');
    if (document.getElementById('clicker-announcement-title')) document.getElementById('clicker-announcement-title').value = "";
    if (document.getElementById('clicker-announcement-content')) document.getElementById('clicker-announcement-content').value = "";
    if (document.getElementById('clicker-announcement-link')) document.getElementById('clicker-announcement-link').value = "";
    if (document.getElementById('clicker-announcement-layout')) document.getElementById('clicker-announcement-layout').value = "";
    if (document.getElementById('clicker-announcement-expires')) document.getElementById('clicker-announcement-expires').value = "";
    document.querySelector('[data-checker-announcement-image-upload]')?.setAttribute('hidden', '');
    document.querySelector('[data-checker-announcement-image-remove]')?.setAttribute('hidden', '');
    if (document.getElementById('checker-announcement-title')) document.getElementById('checker-announcement-title').value = "";
    if (document.getElementById('checker-announcement-content')) document.getElementById('checker-announcement-content').value = "";
    if (document.getElementById('checker-announcement-link')) document.getElementById('checker-announcement-link').value = "";
    if (document.getElementById('checker-announcement-layout')) document.getElementById('checker-announcement-layout').value = "";
    if (document.getElementById('checker-announcement-expires')) document.getElementById('checker-announcement-expires').value = "";
    if (course) {
      var clicker_announcement = course.clicker_announcement ? JSON.parse(course.clicker_announcement) : {};
      var checker_announcement = course.checker_announcement ? JSON.parse(course.checker_announcement) : {};
      if (clicker_announcement.image) {
        document.querySelector('[data-clicker-announcement-image-remove]')?.removeAttribute('hidden');
        document.querySelector('[data-clicker-announcement-image-remove]')?.addEventListener("click", async () => {
          ui.setUnsavedChanges(true);
          await save(null, true)
            .catch(error => {
              if (storage.get("developer")) {
                alert(`Error @ admin.js: ${error.message}`);
              } else {
                ui.reportBugModal(null, String(error.stack));
              }
            });
          fetch(domain + '/announcement', {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              course_id: course.id,
              platform: 'clicker',
              usr: storage.get('usr'),
              pwd: storage.get('pwd')
            }),
          })
            .then(async (r) => {
              if (!r.ok) {
                try {
                  var re = await r.json();
                  if (re.error || re.message) {
                    ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
                    throw new Error(re.error || re.message);
                  } else {
                    throw new Error("API error");
                  }
                } catch (e) {
                  throw new Error(e.message || "API error");
                }
              }
              return await r.json();
            })
            .then(() => {
              ui.setUnsavedChanges(false);
              init();
            })
            .catch((e) => {
              console.error(e);
              ui.view("api-fail");
              if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
              pollingOff();
            });
        });
      } else {
        document.querySelector('[data-clicker-announcement-image-upload]')?.removeAttribute('hidden');
      }
      if (clicker_announcement.title && document.getElementById('clicker-announcement-title')) document.getElementById('clicker-announcement-title').value = clicker_announcement.title;
      if (clicker_announcement.content && document.getElementById('clicker-announcement-content')) document.getElementById('clicker-announcement-content').value = clicker_announcement.content;
      if (clicker_announcement.linkTitle && document.getElementById('clicker-announcement-link-title')) document.getElementById('clicker-announcement-link-title').value = clicker_announcement.linkTitle;
      if (clicker_announcement.link && document.getElementById('clicker-announcement-link')) document.getElementById('clicker-announcement-link').value = clicker_announcement.link;
      if (clicker_announcement.layout && document.getElementById('clicker-announcement-layout')) document.getElementById('clicker-announcement-layout').value = clicker_announcement.layout;
      if (clicker_announcement.expires && document.getElementById('clicker-announcement-expires')) document.getElementById('clicker-announcement-expires').value = clicker_announcement.expires;
      if (checker_announcement.image) {
        document.querySelector('[data-checker-announcement-image-remove]')?.removeAttribute('hidden');
        document.querySelector('[data-checker-announcement-image-remove]')?.addEventListener("click", async () => {
          ui.setUnsavedChanges(true);
          await save(null, true)
            .catch(error => {
              if (storage.get("developer")) {
                alert(`Error @ admin.js: ${error.message}`);
              } else {
                ui.reportBugModal(null, String(error.stack));
              }
            });
          fetch(domain + '/announcement', {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              course_id: course.id,
              platform: 'checker',
              usr: storage.get('usr'),
              pwd: storage.get('pwd')
            }),
          })
            .then(async (r) => {
              if (!r.ok) {
                try {
                  var re = await r.json();
                  if (re.error || re.message) {
                    ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
                    throw new Error(re.error || re.message);
                  } else {
                    throw new Error("API error");
                  }
                } catch (e) {
                  throw new Error(e.message || "API error");
                }
              }
              return await r.json();
            })
            .then(() => {
              ui.setUnsavedChanges(false);
              init();
            })
            .catch((e) => {
              console.error(e);
              ui.view("api-fail");
              if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
              pollingOff();
            });
        });
      } else {
        document.querySelector('[data-checker-announcement-image-upload]')?.removeAttribute('hidden');
      }
      if (checker_announcement.title && document.getElementById('checker-announcement-title')) document.getElementById('checker-announcement-title').value = checker_announcement.title;
      if (checker_announcement.content && document.getElementById('checker-announcement-content')) document.getElementById('checker-announcement-content').value = checker_announcement.content;
      if (checker_announcement.linkTitle && document.getElementById('checker-announcement-link-title')) document.getElementById('checker-announcement-link-title').value = checker_announcement.linkTitle;
      if (checker_announcement.link && document.getElementById('checker-announcement-link')) document.getElementById('checker-announcement-link').value = checker_announcement.link;
      if (checker_announcement.layout && document.getElementById('checker-announcement-layout')) document.getElementById('checker-announcement-layout').value = checker_announcement.layout;
      if (checker_announcement.expires && document.getElementById('checker-announcement-expires')) document.getElementById('checker-announcement-expires').value = checker_announcement.expires;
    }
    var c = segments.filter(s => String(s.course) === String(course?.id));
    if (!course && document.querySelector('[data-syllabus-upload]')) document.querySelector('[data-syllabus-upload]').setAttribute('hidden', '');
    if (course && course.syllabus) {
      if (document.querySelector('[data-syllabus-upload]')) document.querySelector('[data-syllabus-upload]').setAttribute('hidden', '');
      if (document.querySelector('[data-syllabus-remove]')) document.querySelector('[data-syllabus-remove]').parentElement.removeAttribute('hidden');
      if (document.querySelector('[data-syllabus-download]')) document.querySelector('[data-syllabus-download]').addEventListener("click", () => {
        window.open(course.syllabus, '_blank');
      });
      if (document.querySelector('[data-syllabus-remove]')) document.querySelector('[data-syllabus-remove]').addEventListener("click", () => {
        ui.setUnsavedChanges(true);
        fetch(domain + '/syllabus', {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            course_id: course.id
          }),
        })
          .then(async (r) => {
            if (!r.ok) {
              try {
                var re = await r.json();
                if (re.error || re.message) {
                  ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
                  throw new Error(re.error || re.message);
                } else {
                  throw new Error("API error");
                }
              } catch (e) {
                throw new Error(e.message || "API error");
              }
            }
            return await r.json();
          })
          .then(() => {
            ui.setUnsavedChanges(false);
            init();
          })
          .catch((e) => {
            console.error(e);
            ui.view("api-fail");
            if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
            pollingOff();
          });
      });
    } else {
      if (document.querySelector('[data-syllabus-remove]')) document.querySelector('[data-syllabus-remove]').parentElement.setAttribute('hidden', '');
      if (document.querySelector('[data-syllabus-upload]')) document.querySelector('[data-syllabus-upload]').removeAttribute('hidden');
    }
    if (document.querySelector('.segment-reports')) document.querySelector('.segment-reports').innerHTML = '';
    if (c.length > 0) {
      if (document.querySelector('.segments .section')) {
        document.querySelector('.segments .section').innerHTML = '';
        c.sort((a, b) => a.order - b.order).forEach(s => {
          if (document.querySelector('.segments .section')) {
            var segment = document.createElement('div');
            segment.className = "section";
            segment.id = `segment-${s.id}`;
            segment.setAttribute("data-swapy-slot", `segmentReorder-${s.id}`);
            var buttonGrid = document.createElement('div');
            buttonGrid.className = "button-grid inputs";
            buttonGrid.setAttribute("data-swapy-item", `segmentReorder-${s.id}`);
            buttonGrid.innerHTML = `<button square data-select tooltip="Select Segment"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button><div class="input-group small"><div class="question-container space"><input type="text" autocomplete="off" class="segment-number-input" value="${s.number}" placeholder="${s.number}" /></div></div><div class="input-group"><div class="question-container space"><input type="text" autocomplete="off" class="segment-name-input" value="${s.name}" placeholder="${s.name}" /></div></div><div class="input-group mediuml"><div class="question-container space"><input type="date" class="segment-due-date" value="${s.due || ''}"></div></div><button square data-remove-segment-input tooltip="Remove Segment"><i class="bi bi-trash"></i></button><button square data-archive-segment tooltip="Archive Segment"><i class="bi bi-archive"></i></button><button square data-edit-segment tooltip="Edit Segment"><i class="bi bi-pencil"></i></button><div class="drag" data-swapy-handle><i class="bi bi-grip-vertical"></i></div>`;
            if (window.innerWidth >= 1000) {
              buttonGrid.addEventListener('mouseenter', () => {
                island(buttonGrid, c.sort((a, b) => a.order - b.order), 'segment', {
                  sourceId: String(s.id),
                  id: `# ${s.number}`,
                  title: `${s.name}`,
                  subtitle: s.due ? `Due ${new Date(`${s.due}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}` : '',
                  lists: [
                    {
                      title: 'Questions',
                      items: JSON.parse(s.question_ids)
                    },
                  ],
                });
              });
              buttonGrid.addEventListener('mouseleave', () => {
                island();
              });
            }
            segment.appendChild(buttonGrid);
            document.querySelector('.segments .section').appendChild(segment);
          }
        });
        var addSegmentButton = document.createElement('button');
        addSegmentButton.setAttribute('data-add-segment-input', '');
        addSegmentButton.innerText = 'Add Segment';
        document.querySelector('.segments .section').appendChild(addSegmentButton);
        if (draggableSegmentReorder) draggableSegmentReorder.destroy();
        draggableSegmentReorder = createSwapy(document.querySelector(".segments .section"), {
          animation: 'none'
        });
        draggableSegmentReorder.onSwapEnd(() => {
          ui.setUnsavedChanges(true);
        });
      }
      if (document.querySelector('.segment-reports')) {
        const $filterSegment = document.querySelector(".filter-segment-input");
        const $filterQuestion = document.querySelector(".filter-question-input");
        const $sortSeat = document.querySelector(".filter-seat-input");
        const $filterReport = document.querySelector('#filter-report-responses [aria-selected="true"]');
        const $sortReport = document.querySelector('#sort-report-responses [aria-selected="true"]');
        const $hideIncorrect = document.getElementById('hideIncorrectAttempts');
        const $hideUnanswered = document.getElementById('hideUnanswered');
        const $useRoster = document.getElementById('useRoster');
        const $coursePeriod = document.querySelector(".course-period-input");
        const course = courses.find(c => String(c.id) === $coursePeriod?.value) || {};
        const coursePeriods = new Set(JSON.parse(course.periods || '[]'));
        const rosterByPeriod = {};
        if ($useRoster?.checked) rosters.forEach(r => {
          if (coursePeriods.has(r.period)) rosterByPeriod[r.period] = r;
        });
        const filteredSegments = c.filter(seg => {
          if (!$filterSegment?.value) return true;
          return String(seg.id) === $filterSegment.value;
        }).sort((a, b) => a.order - b.order);
        filteredSegments.forEach(segment => {
          document.querySelector('.section:has(> .segment-reports)').setAttribute('hidden', '');
          if ($filterSegment?.value) {
            document.querySelector('.segment-reports').innerHTML = '';
          } else {
            document.querySelector('.section:has(> .segment-reports)').removeAttribute('hidden');
          }
          const segmentResponses = [];
          const questionIds = JSON.parse(segment.question_ids);
          const matchingQuestions = questionIds.filter(qId => {
            const q = questions.find(q1 => String(q1.id) === String(qId));
            if (!q) return false;
            const sortVal = $filterQuestion?.value ?? '';
            if (sortVal.startsWith('"')) return q.number === sortVal.replaceAll('"', '');
            return q.number.startsWith(sortVal);
          });
          matchingQuestions.forEach(qId => {
            const question = questions.find(q1 => String(q1.id) === String(qId));
            if (!question) return;
            let resp = responses
              .filter(r => {
                const seat = String(r.seatCode);
                const period = Number(seat[0]);
                return coursePeriods.has(period);
              })
              .filter(r => String(r.segment) === String(segment.id))
              .filter(r => r.question_id === question.id)
              .filter(r => String(r.seatCode).startsWith($sortSeat?.value ?? ''));

            if ($hideIncorrect?.checked) {
              const correctIds = new Set(resp.filter(r => r.status === 'Correct').map(r => `${r.question_id}|${r.seatCode}`));
              resp = resp.filter(r => (r.status === 'Correct') || !correctIds.has(`${r.question_id}|${r.seatCode}`));
            }
            const filterMode = $filterReport?.getAttribute('data-value');
            if ((filterMode === 'first') || (filterMode === 'last')) {
              const map = new Map();
              resp.forEach(r => {
                const key = `${r.seatCode}|${r.question_id}`;
                const cur = map.get(key);
                if (!cur) {
                  map.set(key, r);
                } else {
                  if (((filterMode === 'first') && r.id < cur.id) || ((filterMode === 'last') && r.id > cur.id)) map.set(key, r);
                }
              });
              resp = Array.from(map.values());
            }
            const sortMode = $sortReport?.getAttribute('data-value');
            if (sortMode === 'seatCode') {
              resp.sort((a, b) => a.seatCode - b.seatCode);
            } else if ((sortMode === 'studentName') && $useRoster?.checked) {
              resp.sort((a, b) => {
                const getName = seat => {
                  const period = Number(String(seat)[0]);
                  const roster = rosterByPeriod[period];
                  if (!roster) return 'Unknown';
                  const student = JSON.parse(roster.data).find(s => String(s.seatCode) === String(seat));
                  return student ? `${student.last}, ${student.first}` : 'Unknown';
                };
                return getName(a.seatCode).localeCompare(getName(b.seatCode));
              });
            }
            segmentResponses.push(...resp);
          });
          let total = segmentResponses.length || 1;
          let unansweredStudentsCount = 0;
          if ($useRoster?.checked && ($filterReport?.getAttribute('data-value') !== 'all') && !$hideUnanswered?.checked) {
            const totalRosterStudents = new Set();
            Object.values(rosterByPeriod).forEach(roster => {
              JSON.parse(roster.data).forEach(st => totalRosterStudents.add(Number(st.seatCode)));
            });
            if (totalRosterStudents.size) {
              const answered = new Set(segmentResponses.map(r => r.seatCode).filter(sc => totalRosterStudents.has(sc)));
              unansweredStudentsCount = totalRosterStudents.size - answered.size;
              total = segmentResponses.length + unansweredStudentsCount;
            }
          }
          const segEl = document.querySelector('.segment-reports');
          segEl.innerHTML += `
            <div class="segment-report"${questionIds.length ? ` report="segment-${segment.id}"` : ''}>
              <b>Segment ${segment.number} (${questionIds.length} Question${questionIds.length !== 1 ? 's' : ''})</b>
              <p class="segment-marked-for-review-count"><i class="bi bi-bookmark"></i>${segmentResponses.filter(r => r.review_later).length}</p>
              <div class="barcount-wrapper">
                ${segmentResponses.filter(r => r.status === 'Correct').length
              ? `<div class="barcount correct" style="width: calc(${segmentResponses.filter(r => r.status === 'Correct').length / total} * 100%)">
                      ${segmentResponses.filter(r => r.status === 'Correct').length}
                    </div>`
              : ''}
                ${(
              segmentResponses.filter(r => !['Correct', 'Incorrect'].includes(r.status) && !r.status.includes('Recorded')).length +
              unansweredStudentsCount
            )
              ? `<div class="barcount other" style="width: calc(${(
                segmentResponses.filter(r => !['Correct', 'Incorrect'].includes(r.status) && !r.status.includes('Recorded')).length +
                unansweredStudentsCount
              ) / total} * 100%)">
                      ${segmentResponses.filter(r => !['Correct', 'Incorrect'].includes(r.status) && !r.status.includes('Recorded')).length + unansweredStudentsCount}
                    </div>`
              : ''}
                ${segmentResponses.filter(r => r.status.includes('Recorded')).length
              ? `<div class="barcount waiting" style="width: calc(${segmentResponses.filter(r => r.status.includes('Recorded')).length / total} * 100%)">
                      ${segmentResponses.filter(r => r.status.includes('Recorded')).length}
                    </div>`
              : ''}
                ${segmentResponses.filter(r => r.status === 'Incorrect').length
              ? `<div class="barcount incorrect" style="width: calc(${segmentResponses.filter(r => r.status === 'Incorrect').length / total} * 100%)">
                      ${segmentResponses.filter(r => r.status === 'Incorrect').length}
                    </div>`
              : ''}
              </div>
            </div>
            ${questionIds.length ? `<div class="section detailed-report" id="segment-${segment.id}">Rendering...</div>` : ''}
          `;
        });
      }
    } else {
      if (document.querySelector('.segments .section')) document.querySelector('.segments .section').innerHTML = '<button data-add-segment-input>Add Segment</button>';
    }
    const segmentsArchiveTab = document.querySelector('[data-archive-type="segments"]');
    if (segmentsArchiveTab) {
      const segmentsArchives = segmentsArchiveTab.querySelector('.archives');
      const segmentsArchivesList = segmentsArchives.querySelector('.section');
      if (segments.length > 0) {
        segmentsArchiveTab.querySelector('.no-archive').setAttribute('hidden', '');
        segmentsArchives.removeAttribute('hidden');
      } else {
        segmentsArchiveTab.querySelector('.no-archive').removeAttribute('hidden');
        segmentsArchives.setAttribute('hidden', '');
      }
      segmentsArchivesList.innerHTML = '';
      segments.sort((a, b) => a.order - b.order).forEach(segment => {
        var buttonGrid = document.createElement('div');
        buttonGrid.className = "button-grid inputs";
        buttonGrid.setAttribute('archive-type', 'segment');
        buttonGrid.dataset.archiveId = segment.id;
        buttonGrid.innerHTML = `<button square data-select tooltip="Select Item"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button>
        <div class="input-group small">
          <div class="question-container space">
            <input type="text" class="segment-number-input" value="${segment.number}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="question-container space">
            <input type="text" class="segment-name-input" value="${segment.name || ''}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="question-container space">
            <input type="text" class="segment-question-ids-input" value="${JSON.parse(segment.question_ids).map(q => q.id).join(', ')}" disabled />
          </div>
        </div>
        <div class="input-group small">
          <div class="question-container space">
            <input type="text" class="segment-course-input" value="${segment.course || ''}" disabled />
          </div>
        </div>
        <div class="input-group smedium">
          <div class="question-container space">
            <input type="text" class="segment-due-date-input" value="${segment.due || ''}" disabled />
          </div>
        </div>
        <button square data-restore-item tooltip="Restore Item"><i class="bi bi-arrow-counterclockwise"></i></button>`;
        if (window.innerWidth >= 1000) {
          buttonGrid.addEventListener('mouseenter', () => {
            island(buttonGrid, segments.sort((a, b) => a.order - b.order), 'segment', {
              sourceId: String(segment.id),
              id: `# ${segment.number}`,
              title: `${segment.name}`,
              subtitle: segment.due ? `Due ${new Date(`${segment.due}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}` : '',
              lists: [
                {
                  title: 'Questions',
                  items: JSON.parse(segment.question_ids)
                },
              ],
            });
          });
          buttonGrid.addEventListener('mouseleave', () => {
            island();
          });
        }
        segmentsArchivesList.appendChild(buttonGrid);
      });
      segmentsArchivesList.querySelectorAll('[data-restore-item]').forEach(item => item.addEventListener('click', unarchiveModal));
    }
    expandedReports.forEach(er => {
      if (document.getElementById(er)) {
        document.getElementById(er).classList.remove('active');
        setTimeout(() => {
          document.getElementById(er).click();
        }, 1000);
      }
    });
    document.querySelectorAll('[data-add-segment-input]').forEach(a => a.addEventListener('click', addSegment));
    document.querySelectorAll('[data-remove-segment-input]').forEach(a => a.addEventListener('click', removeSegment));
    document.querySelectorAll('[data-add-segment-question-input]').forEach(a => a.addEventListener('click', addSegmentQuestion));
    document.querySelectorAll('[data-remove-segment-question-input]').forEach(a => a.addEventListener('click', removeSegmentQuestion));
    // document.querySelectorAll('[data-toggle-segment]').forEach(a => a.addEventListener('click', toggleSegment));
    document.querySelectorAll('[data-select]').forEach(a => a.addEventListener('click', toggleSelected));
    // document.querySelectorAll('[sort-segment-questions-increasing]').forEach(a => a.addEventListener('click', sortSegmentQuestionsIncreasing));
    // document.querySelectorAll('[sort-segment-questions-decreasing]').forEach(a => a.addEventListener('click', sortSegmentQuestionsDecreasing));
    document.querySelectorAll('[report]').forEach(a => a.addEventListener('click', toggleDetailedReport));
    document.querySelectorAll('[data-edit-segment]').forEach(a => a.addEventListener('click', editSegment));
    document.querySelectorAll('[data-archive-segment]').forEach(a => a.addEventListener('click', () => {
      if (a.parentElement.parentElement.querySelector('[data-swapy-item]') || a.parentElement.parentElement.id) archiveModal('segment', (a.parentElement.parentElement.querySelector('[data-swapy-item]') ? a.parentElement.parentElement.querySelector('[data-swapy-item]').getAttribute('data-swapy-item').split('segmentReorder-')[1] : a.parentElement.parentElement.id.split('segment-')[1]));
    }));
    if (!loadedSegmentEditor && !loadedSegmentCreator) ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  // function toggleSegment() {
  //   if (!active) return;
  //   this.parentElement.parentElement.classList.toggle('expanded');
  // }

  function editSegment(event, segment) {
    if (!active) return;
    if (!segment && this && this.parentElement && this.parentElement.parentElement && (this.parentElement.parentElement.querySelector('[data-swapy-item]') || this.parentElement.parentElement.id)) segment = (this.parentElement.parentElement.querySelector('[data-swapy-item]') ? this.parentElement.parentElement.querySelector('[data-swapy-item]').getAttribute('data-swapy-item').split('segmentReorder-')[1] : this.parentElement.parentElement.id.split('segment-')[1]);
    return window.location.href = segment ? `/admin/editor?segment=${segment}` : '/admin/';
  }

  // Save Course Order
  document.getElementById("save-course-order-button")?.addEventListener("click", () => {
    if (!active) return;
    var updatedCourses = [];
    courses.forEach(course => {
      var coursePeriods = [...document.querySelector(".reorder").children].filter(period => period.querySelector('select').value === String(course.id)).map((c) => { return Number(c.querySelector('input').id.split('period-')[1]) });
      updatedCourses.push({
        id: course.id,
        name: course.name,
        periods: JSON.stringify(coursePeriods),
        registration_locked: JSON.stringify(coursePeriods.filter(period => [...document.querySelector(".reorder").children][period - 1].querySelector('[data-restrict-registration] .bi-unlock').hasAttribute('hidden')))
      })
    });
    ui.setUnsavedChanges(true);
    fetch(domain + '/courses', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        courses: updatedCourses.sort((a, b) => a.id - b.id),
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(c => {
        ui.setUnsavedChanges(false);
        courses = c;
        if (document.querySelector(".course-reorder .reorder")) {
          document.querySelector(".course-reorder .reorder").innerHTML = "";
          for (let i = 1; i < 10; i++) {
            const elem = document.createElement("div");
            elem.classList = "button-grid inputs";
            elem.style = "flex-wrap: nowrap !important;";
            var periodCourse = c.find(course => JSON.parse(course.periods).includes(i));
            var periodCourseId = periodCourse ? periodCourse?.id : null;
            var coursesSelectorString = "";
            c.sort((a, b) => a.id - b.id).forEach(course => {
              coursesSelectorString += `<option value="${course.id}" ${(periodCourseId === course.id) ? 'selected' : ''}>${course.name}</option>`;
            });
            var periodLocked = periodCourse ? JSON.parse(periodCourse.registration_locked || '[]').includes(i) : false;
            elem.innerHTML = `<input type="text" autocomplete="off" data-period="${i}" class="small" value="Period ${i}" disabled /><select class="period-course-selector" value="${periodCourse ? periodCourseId : ''}"><option value="" ${periodCourse ? '' : 'selected'}></option>${coursesSelectorString}</select>${rosters.find(r => String(r.period) === String(i)) ? '<button class="fit" style="min-width: 126px !important;" data-view-roster>View Roster</button>' : '<button class="fit" style="min-width: 126px !important;" data-upload-roster>Upload Roster</button>'}<button square tooltip="Toggle Registration" data-restrict-registration><i class="bi bi-lock" ${periodLocked ? '' : 'hidden'}></i><i class="bi bi-unlock" ${periodLocked ? 'hidden' : ''}></i></button>`;
            document.querySelector(".course-reorder .reorder").appendChild(elem);
          }
          document.querySelectorAll("[data-view-roster]").forEach(a => a.addEventListener("click", viewRoster));
          document.querySelectorAll("[data-upload-roster]").forEach(a => a.addEventListener("click", uploadRoster));
          document.querySelectorAll("[data-restrict-registration]").forEach(a => a.addEventListener("click", () => {
            for (let child of a.children) child.toggleAttribute('hidden');
          }));
        }
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
    // Show submit confirmation
    ui.modeless(`<i class="bi bi-check-lg"></i>`, "Saved");
    ui.reloadUnsavedInputs();
  });

  // Save Segment Order
  // document.getElementById("save-segment-order-button")?.addEventListener("click", () => {
  //   if (!active) return;
  //   var updatedSegments = [...document.querySelector(".segment-reorder .reorder").children].map((segment, i) => {
  //     const segmentNumber = segment.querySelector('input').id.split('-')[1];
  //     return {
  //       order: i,
  //       number: segmentNumber,
  //       name: segment.querySelector('input').value,
  //       question_ids: segments.find(s => String(s.number) === String(segmentNumber)).question_ids,
  //       course: Number(document.querySelector(".course-period-input").value),
  //       due: segments.find(s => String(s.number) === String(segmentNumber)).due
  //     };
  //   }).sort((a, b) => a.order - b.order);
  //   ui.setUnsavedChanges(true);
  //   fetch(domain + '/segments', {
  //     method: "POST",
  //     headers: {
  //       "Content-Type": "application/json",
  //     },
  //     body: JSON.stringify(updatedSegments)
  //   })
  //     .then(async (r) => {
  //       if (!r.ok) {
  //         try {
  //           var re = await r.json();
  //           if (re.error || re.message) {
  //             ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
  //             throw new Error(re.error || re.message);
  //           } else {
  //             throw new Error("API error");
  //           }
  //         } catch (e) {
  //           throw new Error(e.message || "API error");
  //         }
  //       }
  //       return await r.json();
  //     })
  //     .then(c => {
  //       ui.setUnsavedChanges(false);
  //       segments = c;
  //       updateSegments();
  //     })
  //     .catch((e) => {
  //       console.error(e);
  //       ui.view("api-fail");
  //       if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
  //       pollingOff();
  //     });
  //   // Show submit confirmation
  //   ui.modeless(`<i class="bi bi-check-lg"></i>`, "Saved");
  //   ui.reloadUnsavedInputs();
  // });

  // Save
  document.querySelectorAll(".save-button").forEach(w => w.addEventListener("click", save));
  document.querySelectorAll("#create-button").forEach(w => w.addEventListener("click", createSegment));
  document.querySelectorAll("#create-and-exit-button").forEach(w => w.addEventListener("click", () => {
    createSegment(null, true);
  }));
  document.querySelectorAll("#maintenance-mode").forEach(w => w.addEventListener("change", save));

  async function save(event, hideResult) {
    if (!active) return;
    if (!ui.unsavedChanges) {
      if (!hideResult) ui.toast("No changes to save.", 5000, "error", "bi bi-exclamation-triangle-fill");
      return;
    }
    removeAllSelected();
    removeSelecting();
    var updatedInfo = {};
    if (document.querySelector(".course-period-input")) {
      updatedInfo = {
        course: {
          id: document.querySelector(".course-period-input").value,
          name: document.querySelector(".course-input").value,
          clicker_announcement: {
            image: JSON.parse(courses.find(c => String(c.id) === String(document.querySelector(".course-period-input").value))?.clicker_announcement || '{}')?.image || null,
            title: document.getElementById('clicker-announcement-title').value || null,
            content: document.getElementById('clicker-announcement-content').value || null,
            linkTitle: document.getElementById('clicker-announcement-link-title').value || null,
            link: document.getElementById('clicker-announcement-link').value || null,
            layout: document.getElementById('clicker-announcement-layout').value || null,
            expires: document.getElementById('clicker-announcement-expires').value || null,
          },
          checker_announcement: {
            image: JSON.parse(courses.find(c => String(c.id) === String(document.querySelector(".course-period-input").value))?.checker_announcement || '{}')?.image || null,
            title: document.getElementById('checker-announcement-title').value || null,
            content: document.getElementById('checker-announcement-content').value || null,
            linkTitle: document.getElementById('checker-announcement-link-title').value || null,
            link: document.getElementById('checker-announcement-link').value || null,
            layout: document.getElementById('checker-announcement-layout').value || null,
            expires: document.getElementById('checker-announcement-expires').value || null,
          },
        },
        segments: []
      };
      for (const segmentOrder in Array.from(document.querySelectorAll('.segments .section .section')).filter(w => w.querySelector('[data-swapy-item]') || w.id)) {
        const segment = Array.from(document.querySelectorAll('.segments .section .section')).filter(w => w.querySelector('[data-swapy-item]') || w.id)[segmentOrder];
        const segmentId = (segment.querySelector('[data-swapy-item]') ? segment.querySelector('[data-swapy-item]').getAttribute('data-swapy-item') : segment.id).split('-')[1];
        updatedInfo.segments.push({
          order: segmentOrder,
          id: segmentId,
          number: segment.querySelector('.segment-number-input').value,
          name: segment.querySelector('.segment-name-input').value,
          // question_ids: JSON.stringify(Array.from(segment.querySelectorAll('.segment-question-name-input')).filter(q => (q.value.length > 0) && (q.value != ' ') && (q.nextElementSibling.value.length > 0) && (q.nextElementSibling.value != ' ')).map(q => {
          //   return {
          //     name: q.value,
          //     id: q.nextElementSibling.value
          //   };
          // })),
          question_ids: segments.find(s => String(s.id) === String(segmentId)).question_ids,
          due: segment.querySelector('.segment-due-date').value || null,
        });
      }
    } else if (document.querySelector('.questions.section')) {
      updatedInfo = {
        questions: []
      };
      if (document.querySelector(".filter-segment-input").value) updatedInfo.segment = document.querySelector(".filter-segment-input").value || null;
      var newQuestions = questions
        .filter(question => !questionsToDelete.includes(String(question.id)));
      newQuestions = newQuestions.map(q => {
        var allSegmentsQuestionIsIn = segments.filter(e => JSON.parse(e.question_ids).find(qId => String(qId.id) === String(q.id)));
        return {
          ...q,
          segment: segments.find(s => allSegmentsQuestionIsIn[0] && (allSegmentsQuestionIsIn[0].id === s.id))?.id ? Number(segments.find(s => allSegmentsQuestionIsIn[0] && (allSegmentsQuestionIsIn[0].id === s.id))?.id) : null,
          correctAnswers: answers.find(a => a.id === q.id)?.correct_answers || [],
          incorrectAnswers: answers.find(a => a.id === q.id)?.incorrect_answers || [],
          modifiedAnswers: false,
        };
      });
      Array.from(document.querySelectorAll('.questions .section .section'))
        .filter(w => w.id)
        .forEach(question => {
          const questionId = (question.querySelector('data-swapy-item-id') ? question.querySelector('data-swapy-item-id').getAttribute('data-swapy-item-id') : question.id).split('-')[1];
          if (!newQuestions.find(q => String(q.id) === questionId)) return;
          newQuestions.find(q => String(q.id) === questionId).number = question.querySelector('.question-number-input').value;
          newQuestions.find(q => String(q.id) === questionId).segment = question.querySelector('.question-segment-input').value;
          newQuestions.find(q => String(q.id) === questionId).question = question.querySelector('.question-text-input').value;
          newQuestions.find(q => String(q.id) === questionId).stem = question.querySelector('.question-stem-input')?.value || null;
          newQuestions.find(q => String(q.id) === questionId).nonscored = question.querySelector('.question-nonscored-input')?.value || null;
          if (renderedEditors[Number(questionId)]) newQuestions.find(q => String(q.id) === questionId).description = JSON.stringify(renderedEditors[Number(questionId)].getContents());
          newQuestions.find(q => String(q.id) === questionId).images = Array.from(question.querySelectorAll('.attachments .image > *')).map(q => {
            return q.getAttribute('data-src');
          });
          newQuestions.find(q => String(q.id) === questionId).correctAnswers = Array.from(question.querySelectorAll('.question-correct-answer-input')).map(q => {
            return q.value;
          });
          newQuestions.find(q => String(q.id) === questionId).incorrectAnswers = Array.from(question.querySelectorAll('.incorrectAnswers .inputs')).map(q => {
            return {
              answer: q.querySelector('.question-incorrect-answer-input').value,
              reason: q.querySelector('.question-incorrect-answer-reason-input').value
            };
          });
          newQuestions.find(q => String(q.id) === questionId).latex = question.querySelector('[data-toggle-latex] i')?.classList.contains('bi-calculator-fill') || false;
          if (question.getAttribute('modified')) newQuestions.find(q => String(q.id) === questionId).modifiedAnswers = true;
        });
      var editedQuestions = [];
      newQuestions.forEach(q => {
        var original = questions.find(orig => String(orig.id) === String(q.id)) || {};
        var changed = false;
        if (String(original.number || '') !== String(q.number || '')) changed = true;
        if (String(segments.find(s => JSON.parse(s.question_ids).find(qId => String(qId.id) === String(q.id)))?.id || '') !== String(q.segment || '')) changed = true;
        if (String((original.question || '').trim()) !== String((q.question || '').trim())) changed = true;
        if (JSON.stringify(JSON.parse(original.images || '[]')) !== JSON.stringify((typeof q.images === 'object') ? (q.images || []) : JSON.parse(q.images || '[]'))) changed = true;
        if (q.modifiedAnswers) changed = true;
        if (original.latex != q.latex) changed = true;
        if (original.description !== q.description) changed = true;
        if ((!q.id && (String(q.id) !== '0')) || !String(q.id).match(/^\d+$/)) changed = true;
        if (changed) editedQuestions.push(q);
      });
      updatedInfo.questions = editedQuestions;
      updatedInfo.deleted_questions = questionsToDelete;
      updatedInfo.edited_only = true;
      if (!editedQuestions.length && !questionsToDelete.length) {
        if (!hideResult) ui.toast("No changes to save.", 5000, "error", "bi bi-exclamation-triangle-fill");
        return;
      }
    } else if (document.querySelector('.ai-manager')) {
      updatedInfo = {
        ai: {
          generator_enabled: document.getElementById('generate-answers').checked,
          checker_enabled: document.getElementById('check-responses').checked,
          generate_answers_prompt: document.getElementById('generate-answers-prompt').value,
          check_responses_prompt: document.getElementById('check-responses-prompt').value,
          maintenance_enabled: document.getElementById('maintenance-mode').checked
        },
      };
    }
    for (const key in updatedInfo) {
      if (Object.prototype.hasOwnProperty.call(updatedInfo, key)) {
        formData.append(key, (typeof updatedInfo[key] === 'string') ? updatedInfo[key] : JSON.stringify(updatedInfo[key]));
      }
    }
    formData.append('usr', storage.get("usr"));
    formData.append('pwd', storage.get("pwd"));
    ui.setUnsavedChanges(true);
    keepSegment = document.querySelector(".filter-segment-input")?.value || null;
    fetch(domain + '/save', {
      method: "POST",
      body: formData,
    })
      .then(async r => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
      })
      .then(() => {
        ui.setUnsavedChanges(false);
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
    document.querySelectorAll(".save-button").forEach(w => w.disabled = true);
    window.scroll(0, 0);
    if (typeof hideResult != 'boolean') ui.modeless(`<i class="bi bi-check-lg"></i>`, "Saved");
    await init()
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    setTimeout(() => {
      document.querySelectorAll(".save-button").forEach(w => w.disabled = false);
    }, 2500);
  }

  // function handleDragStart(e) {
  //   if (!active) return;
  //   draggedItem = this.parentNode;
  //   e.dataTransfer.effectAllowed = 'move';
  // }

  // function handleDragOver(e) {
  //   if (!active) return;
  //   e.preventDefault();
  //   e.dataTransfer.dropEffect = 'move';
  // }

  // function handleDropCourse(e) {
  //   if (!active) return;
  //   e.stopPropagation();
  //   const targetItem = this.parentNode;
  //   if (draggedItem !== targetItem) {
  //     let parent = draggedItem.parentNode;
  //     parent.insertBefore(draggedItem, targetItem);
  //   }
  //   const newOrder = [...document.querySelectorAll('.dragCourse')].sort((a, b) => {
  //     return a.getBoundingClientRect().top - b.getBoundingClientRect().top;
  //   });
  //   const parent = document.querySelector('.course-reorder .reorder');
  //   newOrder.forEach(item => parent.appendChild(item));
  //   return false;
  // }

  // function handleDropSegment(e) {
  //   if (!active) return;
  //   e.stopPropagation();
  //   const targetItem = this.parentNode;
  //   if (draggedItem !== targetItem) {
  //     let parent = draggedItem.parentNode;
  //     parent.insertBefore(draggedItem, targetItem);
  //   }
  //   const newOrder = [...document.querySelectorAll('.dragSegment')].sort((a, b) => {
  //     return a.getBoundingClientRect().top - b.getBoundingClientRect().top;
  //   });
  //   const parent = document.querySelector('.segment-reorder .reorder');
  //   newOrder.forEach(item => parent.appendChild(item));
  //   return false;
  // }

  function addSegment() {
    if (!active) return;
    return window.location.href = '/admin/editor';
    // var group = document.createElement('div');
    // group.className = "section";
    // group.id = 'segment-new';
    // var buttonGrid = document.createElement('div');
    // buttonGrid.className = "button-grid inputs";
    // buttonGrid.innerHTML = `<button square data-select><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button><div class="input-group small"><div class="question-container space"><input type="text" autocomplete="off" class="segment-number-input" value="0" /></div></div><div class="input-group"><div class="question-container space"><input type="text" autocomplete="off" class="segment-name-input" value="" /></div></div><div class="input-group mediuml"><div class="question-container space"><input type="date" class="segment-due-date"></div></div><button square data-remove-segment-input><i class="bi bi-trash"></i></button><button square data-toggle-segment><i class="bi bi-caret-down-fill"></i><i class="bi bi-caret-up-fill"></i></button>`;
    // group.appendChild(buttonGrid);
    // var questions = document.createElement('div');
    // questions.classList = "questions";
    // questions.innerHTML = `<div class="button-grid inputs"><div class="input-group small"><label>Name</label><label>ID</label></div><div class="input-group"><input type="text" autocomplete="off" class="segment-question-name-input" value="" /><input type="text" autocomplete="off" class="segment-question-id-input" value="" /></div><div class="input-group fit"><button square data-add-segment-question-input><i class="bi bi-plus"></i></button><button square data-remove-segment-question-input disabled><i class="bi bi-dash"></i></button></div></div>`;
    // group.appendChild(questions);
    // this.parentElement.insertBefore(group, this.parentElement.children[this.parentElement.children.length - 1]);
    // document.querySelectorAll('[data-remove-segment-input]').forEach(a => a.removeEventListener('click', removeSegment));
    // document.querySelectorAll('[data-remove-segment-input]').forEach(a => a.addEventListener('click', removeSegment));
    // document.querySelectorAll('[data-add-segment-question-input]').forEach(a => a.addEventListener('click', addSegmentQuestion));
    // document.querySelectorAll('[data-remove-segment-question-input]').forEach(a => a.addEventListener('click', removeSegmentQuestion));
    // document.querySelectorAll('[data-toggle-segment]').forEach(a => a.addEventListener('click', toggleSegment));
    // document.querySelectorAll('[data-select]').forEach(a => a.addEventListener('click', toggleSelected));
  }

  function removeSegment() {
    if (!active) return;
    ui.modal({
      title: 'Delete Segment',
      body: '<p>Are you sure you want to delete this segment? On save this action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Delete',
          class: 'submit-button',
          onclick: () => {
            removeSegmentRemove(this);
          },
          close: true,
        },
      ],
    });
  }

  function removeSegmentRemove(e) {
    if (!active) return;
    e.parentElement.parentElement.remove();
    ui.setUnsavedChanges(true);
  }

  function addSegmentQuestion() {
    if (!active) return;
    var group = document.createElement('div');
    group.className = "input-group";
    group.innerHTML = `<input type="text" autocomplete="off" class="segment-question-name-input" value="" /><input type="number" autocomplete="off" class="segment-question-id-input" value="" />`;
    this.parentElement.parentElement.insertBefore(group, this.parentElement);
    this.parentElement.querySelector('[data-remove-segment-question-input]').disabled = false;
    this.parentElement.querySelector('[data-remove-segment-question-input]').addEventListener('click', removeSegmentQuestion);
    ui.reloadUnsavedInputs();
  }

  function removeSegmentQuestion() {
    if (!active) return;
    this.parentElement.parentElement.children[this.parentElement.parentElement.children.length - 2].remove();
    if (this.parentElement.parentElement.children.length === 3) {
      this.parentElement.querySelector('[data-remove-segment-question-input]').disabled = true;
    }
  }

  async function updateQuestions() {
    if (questions.length > 0) {
      if (document.querySelector('.questions .section')) {
        var filteredQuestions = questions;
        if (document.querySelector(".filter-segment-input")) {
          var selectedSegment = segments.find(segment => String(segment.id) === document.querySelector(".filter-segment-input").value);
          if (selectedSegment) filteredQuestions = filteredQuestions.filter(q => JSON.parse(selectedSegment.question_ids).find(qId => String(qId.id) === String(q.id)));
        }
        if (this && (this.classList.contains('filter-segment-input'))) pagination.questions.page = 0;
        pagination.questions.total = filteredQuestions.length;
        if (document.querySelector('.questions .current-page')) {
          const currentPage = document.querySelector('.questions .current-page');
          const input = currentPage.querySelector('.current-page-input');
          const totalSpan = currentPage.querySelector('.current-page-total');
          const totalPages = Math.max(1, Math.ceil((pagination.questions.total || 0) / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination.questions.perPage)));
          if (input) input.value = Math.min(Math.max(1, pagination.questions.page + 1), totalPages);
          if (totalSpan) totalSpan.innerText = totalPages;
          if (input && !input._pageHandlerAttached) {
            input.addEventListener('change', (e) => {
              let v = parseInt(e.target.value) || 1;
              if (v < 1) v = 1;
              if (v > totalPages) v = totalPages;
              e.target.value = v;
              goToPage(document.querySelector('.questions .pagination'), v - 1);
            });
            input._pageHandlerAttached = true;
          }
        }
        var currentPageQuestions = filteredQuestions.slice(pagination.questions.page * (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination.questions.perPage), (pagination.questions.page + 1) * (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination.questions.perPage));
        syncPagination();
        renderedEditors = {};
        document.querySelector('.questions .section').innerHTML = '';
        currentPageQuestions.forEach(q => {
          const isStem = questions.find(question1 => String(question1.stem || '') === String(q.id)) ? true : false;
          var question = document.createElement('div');
          question.className = "section";
          question.id = `question-${q.id}`;
          var buttonGrid = document.createElement('div');
          buttonGrid.className = "button-grid inputs";
          var allSegmentsQuestionIsIn = segments.filter(e => JSON.parse(e.question_ids).find(qId => String(qId.id) === String(q.id)));
          var segmentsString = "";
          segments.forEach(s => {
            segmentsString += `<option value="${s.id}"${(allSegmentsQuestionIsIn[0] && (allSegmentsQuestionIsIn[0].id === s.id)) ? ' selected' : ''}>${s.number}</option>`;
          });
          buttonGrid.innerHTML = `<button square data-select tooltip="Select Question"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button><div class="input-group small"><div class="question-container space"><input type="text" autocomplete="off" class="question-id-input" value="${q.id}" disabled /></div></div><div class="input-group small"><div class="question-container space"><input type="text" autocomplete="off" class="question-number-input" value="${q.number}" placeholder="${q.number}" /></div></div><div class="input-group small ${isStem ? 'hidden' : ''}"><div class="question-container space"><select class="question-segment-input">${segmentsString}</select></div></div><div class="input-group"><div class="question-container space"><input type="text" autocomplete="off" class="question-text-input" value="${q.question}" placeholder="${q.question}" /></div></div>${!isStem ? `<button square data-toggle-latex tooltip="Toggle LaTeX Title"><i class="bi bi-${q.latex ? 'calculator-fill' : 'cursor-text'}"></i></button>` : ''}<button square data-remove-question-input tooltip="Remove Question"><i class="bi bi-trash"></i></button><button square data-archive-question-input tooltip="Archive Question"><i class="bi bi-archive"></i></button><button square data-toggle-question tooltip="Expand Question"><i class="bi bi-caret-down-fill"></i><i class="bi bi-caret-up-fill"></i></button>`;
          if (window.innerWidth >= 1000) {
            buttonGrid.addEventListener('mouseenter', () => {
              var question = q;
              island(buttonGrid, filteredQuestions, 'question', {
                sourceId: String(question.id),
                id: `ID ${question.id}`,
                title: `Question ${question.number}`,
                subtitle: `${question.question}`,
                subtitleLatex: question.latex,
                description: question.description,
                attachments: question.images,
                lists: questions.find(q1 => String(q1.stem) === String(question.id)) ? [] : [
                  {
                    title: 'Correct Answers',
                    items: answers.find(a => a.id === question.id)?.correct_answers
                  },
                  {
                    title: 'Incorrect Answers',
                    items: answers.find(a => a.id === question.id)?.incorrect_answers
                  },
                ],
              }, answers);
            });
            buttonGrid.addEventListener('mouseleave', () => {
              island();
            });
          }
          question.appendChild(buttonGrid);
          var questionMathRendering = document.createElement('div');
          questionMathRendering.classList = `renderedMath${q.latex ? ' show' : ''}`;
          questionMathRendering.innerHTML = convertLatexToMarkup(q.question);
          renderMathInElement(questionMathRendering);
          question.appendChild(questionMathRendering);
          buttonGrid.querySelector(".question-text-input").addEventListener('input', (e) => {
            questionMathRendering.innerHTML = convertLatexToMarkup(e.target.value);
            renderMathInElement(questionMathRendering);
          });
          if (!isStem) {
            var buttonGrid2 = document.createElement('div');
            buttonGrid2.className = "button-grid stem-container";
            var stemSelectContainer = document.createElement('div');
            var stemLabel = document.createElement('label');
            stemLabel.innerText = "Stem"
            stemSelectContainer.appendChild(stemLabel);
            var stemSelect = document.createElement('select');
            stemSelect.classList.add('question-stem-input');
            stemSelect.classList = "stem-select";
            stemSelect.innerHTML = `<option value=""${!q.stem ? ' selected' : ''}>No Stem</option>` + questions.filter(question1 => String(question1.id) !== String(q.id)).map(question1 => `<option value="${question1.id}"${(String(q.stem || '') === String(question1.id)) ? ' selected' : ''}>${question1.number}: ${question1.question}</option>`).join('');
            stemSelectContainer.appendChild(stemSelect);
            buttonGrid2.appendChild(stemSelectContainer);
            stemSelect.addEventListener('change', () => {
              question.setAttribute('modified', 'true');
            });
            var nonScoredContainer = document.createElement('div');
            nonScoredContainer.style.minWidth = "156px";
            var nonScoredLabel = document.createElement('label');
            nonScoredLabel.innerText = "Scored"
            nonScoredContainer.appendChild(nonScoredLabel);
            var nonScoredSelect = document.createElement('select');
            nonScoredSelect.classList.add('question-nonscored-input');
            nonScoredSelect.classList = "stem-select";
            nonScoredSelect.innerHTML = `<option value="0"${!q.nonscored ? ' selected' : ''}>Yes</option><option value="1"${q.nonscored ? ' selected' : ''}>No</option>`;
            nonScoredContainer.appendChild(nonScoredSelect);
            buttonGrid2.appendChild(nonScoredContainer);
            nonScoredSelect.addEventListener('change', () => {
              question.setAttribute('modified', 'true');
            });
            question.appendChild(buttonGrid2);
          }
          var textareaContainer = document.createElement('div');
          textareaContainer.classList = "description";
          var toolbar = document.createElement('div');
          toolbar.innerHTML = `<div class="toolbar-container">
            <span class="ql-formats">
              <select class="ql-font" tooltip="Font"></select>
              <select class="ql-size" tooltip="Text Size"></select>
            </span>
            <span class="ql-formats">
              <button class="ql-bold" tooltip="Bold"></button>
              <button class="ql-italic" tooltip="Italic"></button>
              <button class="ql-underline" tooltip="Underline"></button>
              <button class="ql-strike" tooltip="Strikethrough"></button>
              <button class="ql-faz-emoji" tooltip="Emoji"></button>
            </span>
            <span class="ql-formats">
              <select class="ql-color" tooltip="Text Color"></select>
              <select class="ql-background" tooltip="Highlight"></select>
            </span>
            <span class="ql-formats">
              <button class="ql-script" value="sub" tooltip="Subscript"></button>
              <button class="ql-script" value="super" tooltip="Superscript"></button>
            </span>
            <span class="ql-formats">
              <button class="ql-header" value="1" tooltip="Heading"></button>
              <button class="ql-header" value="2" tooltip="Subheading"></button>
              <button class="ql-blockquote" tooltip="Blockquote"></button>
              <button class="ql-code-block" tooltip="Code Block"></button>
            </span>
            <span class="ql-formats">
              <button class="ql-list" value="ordered" tooltip="Number List"></button>
              <button class="ql-list" value="bullet" tooltip="Bullet List"></button>
              <button class="ql-indent" value="-1" tooltip="Remove Indent"></button>
              <button class="ql-indent" value="+1" tooltip="Indent"></button>
            </span>
            <span class="ql-formats">
              <button class="ql-direction" value="rtl" tooltip="Text Direction"></button>
              <select class="ql-align" tooltip="Alignment"></select>
            </span>
            <span class="ql-formats">
              <button class="ql-link" tooltip="Link"></button>
              <button class="ql-image" tooltip="Image"></button>
              <button class="ql-video" tooltip="Video"></button>
              <button class="ql-formula" tooltip="LaTeX"></button>
            </span>
            <span class="ql-formats">
              <button class="ql-clean" tooltip="Clear Formatting"></button>
              <button data-clear-rich-content tooltip="Clear Description"><i class="bi bi-x-lg"></i></button>
            </span>
            <span class="ql-formats">
              <button data-export-rich-content tooltip="Export To Clipboard"><i class="bi bi-clipboard-fill"></i></button>
              <button data-import-rich-content tooltip="Import From Clipboard"><i class="bi bi-clipboard-plus-fill"></i></button>
            </span>
            <span class="ql-formats">
              <button data-undo-rich-content tooltip="Undo"><i class="bi bi-arrow-counterclockwise"></i></button>
              <button data-redo-rich-content tooltip="Redo"><i class="bi bi-arrow-clockwise"></i></button>
            </span>
          </div>`;
          textareaContainer.appendChild(toolbar);
          var textarea = document.createElement('div');
          textarea.classList.add('textarea');
          textarea.setAttribute('content', q.description || '');
          textareaContainer.appendChild(textarea);
          question.appendChild(textareaContainer);
          var images = document.createElement('div');
          images.classList = "attachments";
          JSON.parse(q.images).forEach(q => {
            var image = document.createElement('div');
            image.classList = "image";
            image.innerHTML = `<img data-src="${q}" />`;
            image.addEventListener('click', removeImage);
            images.appendChild(image);
          });
          var drop = document.createElement('div');
          drop.classList = "drop";
          drop.innerHTML = "+";
          drop.dataset.questionId = q.id;
          drop.addEventListener('click', renderPond);
          images.appendChild(drop);
          question.appendChild(images);
          if (isStem) {
            var isStemMessage = document.createElement('ul');
            isStemMessage.classList = "stem-container";
            isStemMessage.innerHTML = `<br>This question is the stem for the following question(s):<br>${questions.filter(question1 => String(question1.stem || '') === String(q.id)).map(question1 => `<li>Segment ${allSegmentsQuestionIsIn[0]?.number || 'N/A'} Number ${question1.number}</li>`).join('')}`;
            question.appendChild(isStemMessage);
          } else {
            var autofillAIAnswersContainer = document.createElement('div');
            autofillAIAnswersContainer.classList = "answers";
            var autofillAIAnswers = document.createElement('button');
            autofillAIAnswers.setAttribute('data-autofill-answers', '');
            autofillAIAnswers.innerHTML = '<i class="bi bi-openai"></i> Autofill Answers';
            autofillAIAnswersContainer.appendChild(autofillAIAnswers);
            question.appendChild(autofillAIAnswersContainer);
            var correctAnswers = document.createElement('div');
            correctAnswers.classList = "answers";
            var correctAnswersString = "";
            var questionAnswers = answers.find(a => a.id === q.id);
            questionAnswers.correct_answers.forEach(a => {
              correctAnswersString += `<div class="button-grid inputs"><input type="text" autocomplete="off" class="question-correct-answer-input" value="${a}" placeholder="${a}" /><button data-remove-correct-answer-input square><i class="bi bi-dash"></i></button><button data-convert-correct-answer-to-incorrect-answer square><i class="bi bi-arrow-down-up"></i></button></div>`;
            });
            correctAnswers.innerHTML = `<b>Correct Answers</b><div class="section correctAnswers">${correctAnswersString}<button data-add-correct-answer-input>Add Correct Answer</button></div>`;
            question.appendChild(correctAnswers);
            var incorrectAnswers = document.createElement('div');
            incorrectAnswers.classList = "answers";
            var incorrectAnswersString = "";
            questionAnswers.incorrect_answers.forEach(a => {
              incorrectAnswersString += `<div class="button-grid inputs"><input type="text" autocomplete="off" class="question-incorrect-answer-input" value="${a.answer}" placeholder="${a.answer || 'Answer'}" /><input type="text" autocomplete="off" class="question-incorrect-answer-reason-input" value="${a.reason}" placeholder="${a.reason || 'Reason'}" /><button data-remove-incorrect-answer-input square><i class="bi bi-dash"></i></button><button data-convert-incorrect-answer-to-correct-answer square><i class="bi bi-arrow-down-up"></i></button></div>`;
            });
            incorrectAnswers.innerHTML = `<b>Incorrect Answers</b><div class="section incorrectAnswers">${incorrectAnswersString}<button data-add-incorrect-answer-input>Add Incorrect Answer</button></div>`;
            question.appendChild(incorrectAnswers);
          }
          document.querySelector('.questions .section').appendChild(question);
          if (!isStem) question.querySelectorAll('.question-correct-answer-input, .question-incorrect-answer-input, .question-incorrect-answer-reason-input').forEach(questionAnswerInput => questionAnswerInput.addEventListener('change', () => {
            question.setAttribute('modified', 'true');
          }));
        });
        var addQuestionButton = document.createElement('button');
        addQuestionButton.setAttribute('data-add-question-input', '');
        addQuestionButton.innerText = "Add Question";
        document.querySelector('.questions .section').appendChild(addQuestionButton);
      }
    } else {
      if (document.querySelector('.questions .section')) document.querySelector('.questions .section').innerHTML = '<button data-add-question-input>Add Question</button>';
    }
    const questionsArchiveTab = document.querySelector('[data-archive-type="questions"]');
    if (questionsArchiveTab) {
      const questionsArchives = questionsArchiveTab.querySelector('.archives');
      const questionsArchivesList = questionsArchives.querySelector('.section');
      if (questions.length > 0) {
        questionsArchiveTab.querySelector('.no-archive').setAttribute('hidden', '');
        questionsArchives.removeAttribute('hidden');
      } else {
        questionsArchiveTab.querySelector('.no-archive').removeAttribute('hidden');
        questionsArchives.setAttribute('hidden', '');
      }
      questionsArchivesList.innerHTML = '';
      questions.sort((a, b) => a.order - b.order).forEach(question => {
        var buttonGrid = document.createElement('div');
        buttonGrid.className = "button-grid inputs";
        buttonGrid.setAttribute('archive-type', 'question');
        buttonGrid.dataset.archiveId = question.id;
        buttonGrid.innerHTML = `<button square data-select tooltip="Select Item"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button>
        <div class="input-group rsmall">
          <div class="question-container space">
            <input type="text" class="question-id-input" value="${question.id}" disabled />
          </div>
        </div>
        <div class="input-group small">
          <div class="question-container space">
            <input type="text" class="question-number-input" value="${question.number}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="question-container space">
            <input type="text" class="question-question-input" value="${question.question || ''}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="question-container space">
            <input type="text" class="question-images-input" value="${JSON.parse(question.images).join(', ')}" disabled />
          </div>
        </div>
        <div class="input-group rsmall">
          <div class="question-container space">
            <input type="text" class="question-latex-input" value="${question.latex || ''}" disabled />
          </div>
        </div>
        <button square data-restore-item tooltip="Restore Item"><i class="bi bi-arrow-counterclockwise"></i></button>`;
        if (window.innerWidth >= 1000) {
          buttonGrid.addEventListener('mouseenter', () => {
            island(buttonGrid, filteredQuestions, 'question', {
              sourceId: String(question.id),
              id: `ID ${question.id}`,
              title: `Question ${question.number}`,
              subtitle: `${question.question}`,
              subtitleLatex: question.latex,
              description: question.description,
              attachments: question.images,
              lists: questions.find(q1 => String(q1.stem) === String(question.id)) ? [] : [
                {
                  title: 'Correct Answers',
                  items: answers.find(a => a.id === question.id)?.correct_answers
                },
                {
                  title: 'Incorrect Answers',
                  items: answers.find(a => a.id === question.id)?.incorrect_answers
                },
              ],
            }, answers);
          });
          buttonGrid.addEventListener('mouseleave', () => {
            island();
          });
        }
        questionsArchivesList.appendChild(buttonGrid);
      });
      questionsArchivesList.querySelectorAll('[data-restore-item]').forEach(item => item.addEventListener('click', unarchiveModal));
    }
    document.querySelectorAll('[data-add-question-input]').forEach(a => a.addEventListener('click', addQuestion));
    document.querySelectorAll('[data-remove-question-input]').forEach(a => a.addEventListener('click', () => removeQuestion(null, a)));
    document.querySelectorAll('[data-toggle-question]').forEach(a => a.addEventListener('click', toggleQuestion));
    document.querySelectorAll('[data-select]').forEach(a => a.addEventListener('click', toggleSelected));
    document.querySelectorAll('[data-add-correct-answer-input]').forEach(a => a.addEventListener('click', addCorrectAnswer));
    document.querySelectorAll('[data-add-incorrect-answer-input]').forEach(a => a.addEventListener('click', addIncorrectAnswer));
    document.querySelectorAll('[data-remove-correct-answer-input]').forEach(a => a.addEventListener('click', removeCorrectAnswer));
    document.querySelectorAll('[data-remove-incorrect-answer-input]').forEach(a => a.addEventListener('click', removeIncorrectAnswer));
    document.querySelectorAll('[data-convert-correct-answer-to-incorrect-answer]').forEach(a => a.addEventListener('click', convertToIncorrectAnswer));
    document.querySelectorAll('[data-convert-incorrect-answer-to-correct-answer]').forEach(a => a.addEventListener('click', convertToCorrectAnswer));
    document.querySelectorAll('[data-toggle-latex]').forEach(a => a.addEventListener('click', toggleQuestionLatex));
    document.querySelectorAll('[data-archive-question-input]').forEach(a => a.addEventListener('click', () => {
      if (a.parentElement.parentElement.id) archiveModal('question', a.parentElement.parentElement.id.split('question-')[1]);
    }));
    document.querySelectorAll('[data-clear-rich-content]').forEach(a => a.addEventListener('click', () => {
      if (!a.parentElement.parentElement.parentElement.parentElement.parentElement.id) return;
      renderedEditors[Number(a.parentElement.parentElement.parentElement.parentElement.parentElement.id.split('question-')[1])].setContents();
    }));
    document.querySelectorAll('[data-undo-rich-content]').forEach(a => a.addEventListener('click', () => {
      if (!a.parentElement.parentElement.parentElement.parentElement.parentElement.id) return;
      renderedEditors[Number(a.parentElement.parentElement.parentElement.parentElement.parentElement.id.split('question-')[1])].history.undo();
    }));
    document.querySelectorAll('[data-redo-rich-content]').forEach(a => a.addEventListener('click', () => {
      if (!a.parentElement.parentElement.parentElement.parentElement.parentElement.id) return;
      renderedEditors[Number(a.parentElement.parentElement.parentElement.parentElement.parentElement.id.split('question-')[1])].history.redo();
    }));
    document.querySelectorAll('[data-export-rich-content]').forEach(a => a.addEventListener('click', () => {
      if (!a.parentElement.parentElement.parentElement.parentElement.parentElement.id) return;
      navigator.clipboard.writeText(JSON.stringify(renderedEditors[Number(a.parentElement.parentElement.parentElement.parentElement.parentElement.id.split('question-')[1])].getContents())).then(() => {
        ui.toast("Content copied to clipboard.", 3000, "success", "bi bi-clipboard-check-fill");
      }).catch((err) => {
        console.error('Failed to copy content: ', err);
        ui.toast("Failed to copy content to clipboard.", 5000, "error", "bi bi-exclamation-triangle-fill");
      });
    }));
    document.querySelectorAll('[data-import-rich-content]').forEach(a => a.addEventListener('click', () => {
      if (!a.parentElement.parentElement.parentElement.parentElement.parentElement.id) return;
      navigator.clipboard.readText().then((text) => {
        try {
          const content = JSON.parse(text);
          if (!text || !text.includes("ops") || !content) return ui.toast("Invalid clipboard content.", 5000, "error", "bi bi-exclamation-triangle-fill");
          renderedEditors[Number(a.parentElement.parentElement.parentElement.parentElement.parentElement.id.split('question-')[1])].setContents(content);
          ui.toast("Content imported from clipboard.", 3000, "success", "bi bi-clipboard-check-fill");
        } catch (err) {
          console.error('Failed to parse content: ', err);
          ui.toast("Failed to parse content from clipboard.", 5000, "error", "bi bi-exclamation-triangle-fill");
        }
      }).catch((err) => {
        console.error('Failed to read clipboard: ', err);
        ui.toast("Failed to read content from clipboard.", 5000, "error", "bi bi-exclamation-triangle-fill");
      });
    }));
    document.querySelectorAll('[data-autofill-answers]').forEach(a => a.addEventListener('click', autofillAnswers));
    if (!loadedSegmentEditor && !loadedSegmentCreator) ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  function addCorrectAnswer() {
    if (!active) return;
    var input = document.createElement('div');
    input.className = "button-grid inputs";
    input.innerHTML = `<input type="text" autocomplete="off" class="question-correct-answer-input" value="" placeholder="Answer" /><button data-remove-correct-answer-input square><i class="bi bi-dash"></i></button><button data-convert-correct-answer-to-incorrect-answer square><i class="bi bi-arrow-down-up"></i></button>`;
    this.parentElement.insertBefore(input, this);
    this.parentElement.parentElement.parentElement.setAttribute('modified', 'true');
    document.querySelectorAll('[data-add-correct-answer-input]').forEach(a => a.addEventListener('click', addCorrectAnswer));
    document.querySelectorAll('[data-remove-correct-answer-input]').forEach(a => a.addEventListener('click', removeCorrectAnswer));
    document.querySelectorAll('[data-convert-correct-answer-to-incorrect-answer]').forEach(a => a.addEventListener('click', convertToIncorrectAnswer));
    ui.reloadUnsavedInputs();
  }

  function addIncorrectAnswer() {
    if (!active) return;
    var input = document.createElement('div');
    input.className = "button-grid inputs";
    input.innerHTML = `<input type="text" autocomplete="off" class="question-incorrect-answer-input" value="" placeholder="Answer" /><input type="text" autocomplete="off" class="question-incorrect-answer-reason-input" value="" placeholder="Reason" /><button data-remove-incorrect-answer-input square><i class="bi bi-dash"></i></button><button data-convert-incorrect-answer-to-correct-answer square><i class="bi bi-arrow-down-up"></i></button>`;
    this.parentElement.insertBefore(input, this);
    this.parentElement.parentElement.parentElement.setAttribute('modified', 'true');
    document.querySelectorAll('[data-add-incorrect-answer-input]').forEach(a => a.addEventListener('click', addIncorrectAnswer));
    document.querySelectorAll('[data-remove-incorrect-answer-input]').forEach(a => a.addEventListener('click', removeIncorrectAnswer));
    document.querySelectorAll('[data-convert-incorrect-answer-to-correct-answer]').forEach(a => a.addEventListener('click', convertToCorrectAnswer));
    ui.reloadUnsavedInputs();
  }

  function removeCorrectAnswer() {
    if (!active) return;
    this.parentElement.parentElement.parentElement.parentElement.setAttribute('modified', 'true');
    this.parentElement.remove();
    ui.setUnsavedChanges(true);
  }

  function removeIncorrectAnswer() {
    if (!active) return;
    this.parentElement.parentElement.parentElement.parentElement.setAttribute('modified', 'true');
    this.parentElement.remove();
    ui.setUnsavedChanges(true);
  }

  function convertToIncorrectAnswer() {
    if (!active) return;
    const answerText = this.parentElement.querySelector('.question-correct-answer-input').value;
    var input = document.createElement('div');
    input.className = "button-grid inputs";
    input.innerHTML = `<input type="text" autocomplete="off" class="question-incorrect-answer-input" value="${answerText}" placeholder="Answer" /><input type="text" autocomplete="off" class="question-incorrect-answer-reason-input" value="" placeholder="Reason" /><button data-remove-incorrect-answer-input square><i class="bi bi-dash"></i></button><button data-convert-incorrect-answer-to-correct-answer square><i class="bi bi-arrow-down-up"></i></button>`;
    this.parentElement.parentElement.parentElement.parentElement.querySelector('.incorrectAnswers').insertBefore(input, this.parentElement.parentElement.parentElement.parentElement.querySelector('.incorrectAnswers [data-add-incorrect-answer-input]'));
    document.querySelectorAll('[data-remove-incorrect-answer-input]').forEach(a => a.addEventListener('click', removeIncorrectAnswer));
    document.querySelectorAll('[data-convert-incorrect-answer-to-correct-answer]').forEach(a => a.addEventListener('click', convertToCorrectAnswer));
    this.parentElement.parentElement.parentElement.parentElement.setAttribute('modified', 'true');
    this.parentElement.remove();
    ui.setUnsavedChanges(true);
  }

  function convertToCorrectAnswer() {
    if (!active) return;
    const answerText = this.parentElement.querySelector('.question-incorrect-answer-input').value;
    var input = document.createElement('div');
    input.className = "button-grid inputs";
    input.innerHTML = `<input type="text" autocomplete="off" class="question-correct-answer-input" value="${answerText}" placeholder="Answer" /><button data-remove-correct-answer-input square><i class="bi bi-dash"></i></button><button data-convert-correct-answer-to-incorrect-answer square><i class="bi bi-arrow-down-up"></i></button>`;
    this.parentElement.parentElement.parentElement.parentElement.querySelector('.correctAnswers').insertBefore(input, this.parentElement.parentElement.parentElement.parentElement.querySelector('.correctAnswers [data-add-correct-answer-input]'));
    document.querySelectorAll('[data-remove-correct-answer-input]').forEach(a => a.addEventListener('click', removeCorrectAnswer));
    document.querySelectorAll('[data-convert-correct-answer-to-incorrect-answer]').forEach(a => a.addEventListener('click', convertToIncorrectAnswer));
    this.parentElement.parentElement.parentElement.parentElement.setAttribute('modified', 'true');
    this.parentElement.remove();
    ui.setUnsavedChanges(true);
  }

  function toggleQuestionLatex() {
    if (!active) return;
    this.disabled = true;
    const icon = this.querySelector('i');
    const question_id = this.parentElement.querySelector('.question-id-input').value;
    var isLatex = false;
    if (!icon.classList.contains('bi-cursor-text')) isLatex = true;
    ui.setUnsavedChanges(true);
    fetch(domain + `/question/${isLatex ? 'not_' : ''}latex`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        question_id
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        if (icon.classList.contains('bi-cursor-text')) {
          icon.classList.remove('bi-cursor-text');
          icon.classList.add('bi-calculator-fill');
          ui.toast("Question name marked as LaTeX.", 3000, "success", "bi bi-calculator-fill");
        } else {
          icon.classList.remove('bi-calculator-fill');
          icon.classList.add('bi-cursor-text');
          ui.toast("Question name marked as plain text.", 3000, "success", "bi bi-cursor-text");
        }
        if (isLatex) {
          this.parentElement.parentElement.querySelector(".renderedMath").classList.remove('show');
        } else {
          this.parentElement.parentElement.querySelector(".renderedMath").innerHTML = convertLatexToMarkup(this.parentElement.querySelector(".question-text-input").value);
          renderMathInElement(this.parentElement.parentElement.querySelector(".renderedMath"));
          this.parentElement.parentElement.querySelector(".renderedMath").classList.add('show');
        }
        this.disabled = false;
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  async function toggleQuestion(event = null, questionId = null) {
    if (questionId) await goToPage(document.querySelector('.questions .current-page'), pageQuestionIsOn(document.querySelector('.questions .current-page'), questionId))
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    const questionContainer = questionId ? document.querySelector(`#question-${questionId}`) : this.parentElement.parentElement;
    if (!questionContainer) return;
    if (questionContainer.classList.contains('expanded')) {
      hideAllQuestions();
    } else {
      hideAllQuestions();
      questionContainer.classList.add('expanded');
      document.querySelector('[data-add-question-input]').style.display = "none";
      // document.querySelectorAll('.save-button').forEach(w => w.style.display = "none");
      if (!questionContainer.classList.contains('rendered')) {
        var textarea = questionContainer.querySelector('.description .textarea');
        if (!textarea) return;
        var textareaContent = textarea.getAttribute('content');
        var toolbar = questionContainer.querySelector('.description .toolbar-container');
        var quill = new Quill(textarea, {
          modules: {
            syntax: true,
            toolbar,
            fazEmoji: {
              collection: 'fluent-emoji',
            },
          },
          placeholder: 'Add some written content to your question...',
          theme: 'snow'
        });
        if (JSON.parse(textareaContent)) quill.setContents(JSON.parse(textareaContent));
        quill.on('text-change', (delta) => {
          ui.setUnsavedChanges(true);
          var pastedLatex = delta.ops.find(op => Object.keys(op).includes('insert'))?.insert;
          if (pastedLatex && (typeof pastedLatex === 'string')) {
            const latexMatches = [...pastedLatex.matchAll(/(\$\$(.+?)\$\$)|(?<!\\)\$(.+?)(?<!\\)\$/gs)];
            latexMatches.forEach(match => {
              const fullMatch = match[0];
              const innerLatex = match[2] || match[3];
              const index = pastedLatex.indexOf(fullMatch);
              quill.deleteText(quill.getSelection(true)?.index + index, fullMatch.length);
              quill.insertEmbed(quill.getSelection(true)?.index + index, 'formula', innerLatex);
              pastedLatex = pastedLatex.replace(fullMatch, ' ');
            });
            pastedLatex = pastedLatex.replace(/(?<!\\)\$/g, '');
          }
        });
        renderedEditors[questionContainer.querySelector('.question-id-input').value] = quill;
        questionContainer.querySelectorAll('img[data-src]:not([src])').forEach(img => img.src = img.getAttribute('data-src'));
      }
    }
  }

  function hideAllQuestions() {
    if (!active) return;
    document.querySelectorAll('.expanded').forEach(q => q.classList.remove('expanded'));
    document.querySelector('[data-add-question-input]').style.display = "block";
    // document.querySelectorAll('.save-button').forEach(w => w.style.display = "block");
  }

  function addQuestion() {
    if (!active) return;
    var group = document.createElement('div');
    group.className = "section";
    group.id = 'question-new';
    var buttonGrid = document.createElement('div');
    buttonGrid.className = "button-grid inputs";
    var segmentsString = "";
    segments.forEach(s => segmentsString += `<option value="${s.id}"${(params.segment && (params.segment === String(s.id))) ? ' selected' : ''}>${s.number}</option>`);
    buttonGrid.innerHTML = `<button square data-select tooltip="Select Question"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button><div class="input-group small"><div class="question-container space"><input type="text" autocomplete="off" class="question-id-input" value="" disabled /></div></div><div class="input-group small"><div class="question-container space"><input type="text" autocomplete="off" class="question-number-input" value="" /></div></div><div class="input-group small"><div class="question-container space"><select class="question-segment-input">${segmentsString}</select></div></div><div class="input-group"><div class="question-container space"><input type="text" autocomplete="off" class="question-text-input" value="" /></div></div><button square data-toggle-latex disabled tooltip="Toggle LaTeX Title"><i class="bi bi-cursor-text"></i></button><button square data-remove-question-input tooltip="Remove Question"><i class="bi bi-trash"></i></button><button square data-toggle-question tooltip="Expand Question"><i class="bi bi-caret-down-fill"></i><i class="bi bi-caret-up-fill"></i></button>`;
    group.appendChild(buttonGrid);
    this.parentElement.insertBefore(group, this.parentElement.children[this.parentElement.children.length - 1]);
    document.querySelectorAll('[data-add-question-input]').forEach(a => a.addEventListener('click', addQuestion));
    document.querySelectorAll('[data-remove-question-input]').forEach(a => a.addEventListener('click', () => removeQuestion(null, a)));
    document.querySelectorAll('[data-toggle-question]').forEach(a => a.addEventListener('click', toggleQuestion));
    document.querySelectorAll('[data-select]').forEach(a => a.addEventListener('click', toggleSelected));
    buttonGrid.querySelector(".question-number-input").focus();
    ui.reloadUnsavedInputs();
  }

  function removeQuestion(event, questionElement) {
    if (!active) return;
    questionElement.parentElement.parentElement.remove();
    questionsToDelete.push(questionElement.parentElement.parentElement.id.split('question-')[1]);
    ui.setUnsavedChanges(true);
    hideAllQuestions();
  }

  async function renderPond() {
    if (!active) return;
    await save(null, true)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    document.querySelector(`#question-${this.dataset.questionId} [data-toggle-question]`).click();
    const url = '/admin/upload?question=' + this.dataset.questionId;
    const width = 600;
    const height = 600;
    const left = (window.screen.width / 2) - (width / 2);
    const top = (window.screen.height / 2) - (height / 2);
    const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
    const newWindow = window.open(url, '_blank', windowFeatures);
    let uploadSuccessful = false;
    window.addEventListener('message', (event) => {
      if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
      if (event.data === 'uploadSuccess') uploadSuccessful = true;
      if (event.data === 'exitToCourse') window.location.href = '/admin/';
    }, false);
    const checkWindowClosed = setInterval(function () {
      if (newWindow && newWindow.closed) {
        clearInterval(checkWindowClosed);
        if (uploadSuccessful) {
          ui.modeless(`<i class="bi bi-cloud-upload"></i>`, "Uploaded");
        } else {
          ui.modeless(`<i class="bi bi-exclamation-triangle"></i>`, "Upload Cancelled");
        }
        init();
      }
    }, 1000);
  }

  async function removeImage(event) {
    if (!active) return;
    const element = event.target;
    const rect = element.getBoundingClientRect();
    const clickYRelativeToElement = event.clientY - rect.top;
    const distanceFromBottom = rect.height - clickYRelativeToElement;
    if (distanceFromBottom <= 26) {
      await save(null, true)
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ admin.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      ui.setUnsavedChanges(true);
      await fetch(domain + '/upload', {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          usr: storage.get("usr"),
          pwd: storage.get("pwd"),
          question_id: event.target.parentElement.parentElement.querySelector('.question-id-input').value,
          file_url: event.target.querySelector('img').src
        }),
      })
        .then(async (r) => {
          if (!r.ok) {
            try {
              var re = await r.json();
              if (re.error || re.message) {
                ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
                throw new Error(re.error || re.message);
              } else {
                throw new Error("API error");
              }
            } catch (e) {
              throw new Error(e.message || "API error");
            }
          }
          return await r.json();
        })
        .then(() => {
          ui.setUnsavedChanges(false);
          ui.modeless(`<i class="bi bi-file-earmark-x"></i>`, "Removed");
          init();
        })
        .catch((e) => {
          console.error(e);
          ui.view("api-fail");
          if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
          pollingOff();
        });
    } else {
      window.open(event.target.src);
    }
  }

  async function updateResponses() {
    expandedReports = [];
    document.querySelectorAll('.detailed-report.active').forEach(dr => expandedReports.push(dr.id));
    if (document.querySelector('.awaitingResponses .section')) document.querySelector('.awaitingResponses .section').innerHTML = '';
    if (document.querySelector('.trendingResponses .section')) document.querySelector('.trendingResponses .section').innerHTML = '';
    if (document.querySelector('.responses .section')) document.querySelector('.responses .section').innerHTML = '';
    if (document.querySelector('.seat-code-reports')) document.querySelector('.seat-code-reports').innerHTML = '';
    var trendingResponses = [];
    var timedResponses = [];
    const coursePeriodInput = document.querySelector(".course-period-input");
    const filterSegmentInput = document.querySelector(".filter-segment-input");
    const filterQuestionInput = document.querySelector(".filter-question-input");
    const filterSeatInput = document.querySelector(".filter-seat-input");
    const sortResponsesInput = document.querySelector(".sort-responses-input");
    const awaitingSection = document.querySelector('.awaitingResponses .section');
    const responsesSection = document.querySelector('.responses .section');
    const hasAwaitingSection = !!awaitingSection;
    const hasResponsesSection = !!responsesSection;
    const selectedCourse = courses.find(course => String(course.id) === coursePeriodInput?.value);
    const selectedCourseId = selectedCourse ? String(selectedCourse.id) : null;
    const selectedCoursePeriods = selectedCourse?.periods ? JSON.parse(selectedCourse.periods) : null;
    const filterSegmentValue = filterSegmentInput?.value;
    const filterQuestionValue = filterQuestionInput?.value || '';
    const filterSeatValue = filterSeatInput?.value || '';
    const sortResponsesValue = sortResponsesInput?.value || '';
    const questionById = new Map(questions.map(question => [String(question.id), question]));
    const answerById = new Map(answers.map(answer => [String(answer.id), answer]));
    const segmentById = new Map(segments.map(segment => [String(segment.id), segment]));
    const segmentQuestionIdsCache = new Map();
    const getSegmentQuestionIds = segment => {
      const cacheKey = String(segment.id);
      if (segmentQuestionIdsCache.has(cacheKey)) return segmentQuestionIdsCache.get(cacheKey);
      let questionIds = [];
      try {
        questionIds = JSON.parse(segment.question_ids || '[]');
      } catch {
        questionIds = [];
      }
      segmentQuestionIdsCache.set(cacheKey, questionIds);
      return questionIds;
    };
    const getResponseSegment = r => {
      const exactSegment = segmentById.get(String(r.segment));
      if (exactSegment && (!selectedCourseId || String(exactSegment.course) === selectedCourseId)) return exactSegment;
      if (!selectedCourseId) return null;
      return segments.find(segment => String(segment.course) === selectedCourseId && getSegmentQuestionIds(segment)?.some(question => String(question.id) === String(r.question_id))) || null;
    };
    var responses1 = responses
      .filter(r => selectedCoursePeriods ? selectedCoursePeriods.includes(Number(String(r.seatCode)[0])) : false)
      .filter(r => filterSegmentValue ? String(getResponseSegment(r)?.id || '-') === filterSegmentValue : true)
      .filter(r => filterQuestionValue.startsWith('"') ? (questionById.get(String(r.question_id))?.number === filterQuestionValue.replaceAll('"', '')) : (questionById.get(String(r.question_id))?.number || '').startsWith(filterQuestionValue))
      .filter(r => String(r.seatCode).startsWith(filterSeatValue))
      .filter(r => !questionById.get(String(r.question_id))?.nonscored)
      .sort((a, b) => {
        if (a.flagged && !b.flagged) return -1;
        if (!a.flagged && b.flagged) return 1;
        return b.id - a.id;
      });
    if (sortResponsesValue === 'order') responses1 = responses1.sort((a, b) => {
      if (a.flagged && !b.flagged) return -1;
      if (!a.flagged && b.flagged) return 1;
      const segmentA = getResponseSegment(a);
      const segmentB = getResponseSegment(b);
      if (segmentA && segmentB) {
        if (segmentA.order && segmentB.order && (segmentA.order !== segmentB.order)) return segmentB.order - segmentA.order;
        if (segmentA.due && segmentB.due && (segmentA.due !== segmentB.due)) return new Date(`${segmentB.due}T00:00:00`) - new Date(`${segmentA.due}T00:00:00`);
        if (segmentA.number !== segmentB.number) {
          const nameA = String(segmentA.number);
          const nameB = String(segmentB.number);
          const numA = parseInt(nameA.match(/\d+/) ? nameA.match(/\d+/)[0] : '0');
          const numB = parseInt(nameB.match(/\d+/) ? nameB.match(/\d+/)[0] : '0');
          const alphaA = (nameA.match(/[a-zA-Z]+/) || [''])[0];
          const alphaB = (nameB.match(/[a-zA-Z]+/) || [''])[0];
          if (numA !== numB) return numB - numA;
          if (alphaA > alphaB) return -1;
          if (alphaA < alphaB) return 1;
        }
        const questionAOrder = JSON.parse(segmentA.question_ids).findIndex(question => String(question.id) === String(a.question_id));
        const questionBOrder = JSON.parse(segmentB.question_ids).findIndex(question => String(question.id) === String(b.question_id));
        if ((questionAOrder !== -1) && (questionBOrder !== -1) && (questionAOrder !== questionBOrder)) return questionAOrder - questionBOrder;
      }
      return b.id - a.id;
    });
    if (this && ((this.classList.contains('course-period-input')) || (this.classList.contains('filter-segment-input')) || (this.classList.contains('filter-question-input')) || (this.classList.contains('filter-seat-input')))) {
      pagination.awaitingResponses.page = 0;
      pagination.responses.page = 0;
    }
    pagination.awaitingResponses.total = responses1.filter(r => ((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && document.querySelector('.awaitingResponses .section')).length;
    pagination.responses.total = responses1.filter(r => !((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && document.querySelector('.responses .section')).length;
    if (document.querySelector('.awaitingResponses .current-page')) {
      const currentPage = document.querySelector('.awaitingResponses .current-page');
      const input = currentPage.querySelector('.current-page-input');
      const totalSpan = currentPage.querySelector('.current-page-total');
      const totalPages = Math.max(1, Math.ceil((pagination.awaitingResponses.total || 0) / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination.awaitingResponses.perPage)));
      if (input) input.value = Math.min(Math.max(1, pagination.awaitingResponses.page + 1), totalPages);
      if (totalSpan) totalSpan.innerText = totalPages;
      if (input && !input._pageHandlerAttached) {
        input.addEventListener('change', (e) => {
          let v = parseInt(e.target.value) || 1;
          if (v < 1) v = 1;
          if (v > totalPages) v = totalPages;
          e.target.value = v;
          goToPage(document.querySelector('.awaitingResponses .pagination'), v - 1);
        });
        input._pageHandlerAttached = true;
      }
    }
    if (document.querySelector('.responses .current-page')) {
      const currentPage = document.querySelector('.responses .current-page');
      const input = currentPage.querySelector('.current-page-input');
      const totalSpan = currentPage.querySelector('.current-page-total');
      const totalPages = Math.max(1, Math.ceil((pagination.responses.total || 0) / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination.responses.perPage)));
      if (input) input.value = Math.min(Math.max(1, pagination.responses.page + 1), totalPages);
      if (totalSpan) totalSpan.innerText = totalPages;
      if (input && !input._pageHandlerAttached) {
        input.addEventListener('change', (e) => {
          let v = parseInt(e.target.value) || 1;
          if (v < 1) v = 1;
          if (v > totalPages) v = totalPages;
          e.target.value = v;
          goToPage(document.querySelector('.responses .pagination'), v - 1);
        });
        input._pageHandlerAttached = true;
      }
    }
    syncPagination();
    const awaitingResponses = [];
    const normalResponses = [];
    const responsesBySeat = new Map();
    for (const r of responses1) {
      if ((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) {
        awaitingResponses.push(r);
      } else {
        normalResponses.push(r);
      }
      let arr = responsesBySeat.get(r.seatCode);
      if (!arr) {
        arr = [];
        responsesBySeat.set(r.seatCode, arr);
      }
      arr.push(r);
      r._timestamp = new Date(r.timestamp);
    }
    for (const arr of responsesBySeat.values()) arr.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    const storedRowsPerPage = storage.get("rowsPerPage");
    const rowsPerPage = storedRowsPerPage ? Number(storedRowsPerPage) : null;
    const developer = storage.get("developer");
    const awaitingRowsPerPage = rowsPerPage || pagination.awaitingResponses.perPage;
    const responsesRowsPerPage = rowsPerPage || pagination.responses.perPage;
    const awaitingPageResponses = hasAwaitingSection ? awaitingResponses.slice(pagination.awaitingResponses.page * awaitingRowsPerPage, (pagination.awaitingResponses.page + 1) * awaitingRowsPerPage) : [];
    const responsesPageResponses = hasResponsesSection ? normalResponses.slice(pagination.responses.page * responsesRowsPerPage, (pagination.responses.page + 1) * responsesRowsPerPage) : [];
    var pageResponses = [...awaitingPageResponses, ...responsesPageResponses];
    pageResponses.forEach(r => {
      if (hasResponsesSection || hasAwaitingSection) {
        var responseString = r.response;
        var isMatrix = null;
        const question = questionById.get(String(r.question_id));
        const answer = answerById.get(String(r.question_id));
        let parsedResponse = null;
        if (responseString.includes('[')) {
          try {
            parsedResponse = JSON.parse(r.response);
            if (responseString.includes('[[')) {
              isMatrix = responseString;
              responseString = JSON.stringify(parsedResponse.map(inner => inner.map(String)))
                .replaceAll('["', '[')
                .replaceAll('","', ', ')
                .replaceAll('"]', ']');
            } else {
              responseString = parsedResponse.join(', ');
            }
          } catch {
            if (developer) console.log(`Invalid JSON: ${r.response}`);
          }
        }
        var correctResponsesString = `Accepted: ${(answer?.correct_answers || []).join(', ')}`;
        const date = r._timestamp;
        let hours = date.getHours();
        const minutes = date.getMinutes();
        const currentDate = r._timestamp;
        var timeTaken = "N/A";
        var timeTakenToRevise = "N/A";
        const sameSeatCodeResponses = responsesBySeat.get(r.seatCode);
        const sameQuestionResponses = sameSeatCodeResponses.filter(a => a.question_id === r.question_id);
        const lastResponseIndex = sameSeatCodeResponses.findIndex(a => new Date(a.timestamp) >= currentDate) - 1;
        const lastResponse = lastResponseIndex >= 0 ? sameSeatCodeResponses[lastResponseIndex] : null;
        const lastSameQuestionResponseIndex = sameQuestionResponses.findIndex(a => new Date(a.timestamp) >= currentDate) - 1;
        const lastSameQuestionResponse = lastSameQuestionResponseIndex >= 0 ? sameQuestionResponses[lastSameQuestionResponseIndex] : null;
        let timeDifference;
        if (lastResponse) {
          timeDifference = calculateTimeDifference(currentDate, lastResponse.timestamp);
          timeTaken = formatTimeDifference(timeDifference);
          timedResponses.push(timeDifference);
        }
        if (lastSameQuestionResponse) {
          timeDifference = calculateTimeDifference(currentDate, lastSameQuestionResponse.timestamp);
          timeTakenToRevise = formatTimeDifference(timeDifference);
        }
        var [daysPart, z, timePart] = r.timeTaken.split(' ');
        const days = parseInt(daysPart, 10);
        timePart = timePart || daysPart;
        const [hours1, minutes1] = timePart.split(':').map(part => parseInt(part, 10));
        const totalHours = days * 24 + hours1;
        let result;
        if (totalHours >= 24) {
          result = `${days}d ${hours1}h`;
        } else if (totalHours >= 1) {
          result = `${hours1}h ${minutes1}m`;
        } else {
          result = `${minutes1}m`;
        }
        const coursePeriodValue = document.querySelector(".course-period-input")?.value;
        const currentCourse = courses.find(course => String(course.id) === coursePeriodValue);
        const questionLookup = new Map(questions.map(q => [String(q.id), q]));
        const answerLookup = new Map(answers.map(a => [String(a.id), a]));
        const hasCorrectResponses = (answerLookup.get(String(questionLookup.get(String(r.question_id)).id)).correct_answers.length > 0);
        const foundSegment = segments.find(s => (String(s.id) === String(r.segment)) && (currentCourse ? (String(s.course) === String(currentCourse.id)) : true));
        const foundSegment2 = segments.find(s => (currentCourse ? (String(s.course) === String(currentCourse.id)) : false) && JSON.parse(s.question_ids || [])?.find(q => String(q.id) === String(r.question_id)));
        var buttonGrid = document.createElement('div');
        buttonGrid.className = "button-grid inputs";
        buttonGrid.id = `response-${r.id}`;
        buttonGrid.innerHTML = `<button square data-select tooltip="Select Item"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button><input type="text" autocomplete="off" class="response-id-input small" value="${r.id}" disabled hidden />${(String(r.flagged) === '1') ? `<button square data-unflag-response tooltip="Unflag Response"><i class="bi bi-flag-fill"></i></button>` : `<button square data-flag-response tooltip="Flag Response"><i class="bi bi-flag"></i></button>`}<input type="text" autocomplete="off" class="response-segment-input small" value="${foundSegment ? (foundSegment.number || r.segment) : (foundSegment2?.number || '-')}" mockDisabled data-segment="${foundSegment ? (foundSegment.id || r.segment) : (foundSegment2?.id || '-')}" /><input type="text" autocomplete="off" class="response-question-input small" value="${questionLookup.get(String(r.question_id))?.number}" mockDisabled data-segment="${foundSegment ? (foundSegment.id || r.segment) : (foundSegment2?.id || '-')}" data-question="${questionLookup.get(String(r.question_id))?.number}" data-question-id="${questionLookup.get(String(r.question_id))?.id}" /><input type="text" autocomplete="off" class="response-question-id-input small" value="${questionLookup.get(String(r.question_id)).id}" disabled hidden /><input type="text" autocomplete="off" class="response-seat-code-input small${(((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && document.querySelector('.awaitingResponses .section') && hasCorrectResponses) ? ' hideonhover' : ''}" value="${r.seatCode}" disabled data-seat-code /><input type="text" autocomplete="off" class="response-time-taken-input small" value="${timeTaken}" disabled data-time-taken${(typeof timeDifference != 'undefined') ? ` time="${timeDifference}"` : ''} /><input type="text" autocomplete="off" class="response-time-taken-input small" value="${timeTakenToRevise}" disabled data-time-taken${(typeof timeDifference != 'undefined') ? ` time="${timeDifference}"` : ''} /><!--<input type="text" autocomplete="off" class="response-time-taken-input small" value="${result}" disabled data-time-taken />--><textarea autocomplete="off" rows="1" class="response-response-input" value="${escapeHTML(responseString)}" ${isMatrix ? 'mockDisabled' : 'disabled'}>${escapeHTML(responseString)}</textarea>${(r.status === 'Incorrect') ? `<button square data-edit-reason tooltip="Edit Reason"><i class="bi bi-reply${(r.reason) ? '-fill' : ''}"></i></button>` : ''}<input type="text" autocomplete="off" class="response-timestamp-input smedium${(((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && document.querySelector('.awaitingResponses .section') && hasCorrectResponses) ? ' hideonhover' : ''}" value="${date.getMonth() + 1}/${date.getDate()} ${hours % 12 || 12}:${minutes < 10 ? '0' + minutes : minutes} ${hours >= 12 ? 'PM' : 'AM'}" disabled />${(((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && document.querySelector('.awaitingResponses .section') && hasCorrectResponses) ? `<textarea autocomplete="off" rows="1" class="response-correct-responses-input showonhover" value="${correctResponsesString}" disabled>${correctResponsesString}</textarea>` : ''}<button square class="mark-correct-button"${(r.status === 'Correct') ? ' disabled' : ''} tooltip="Mark Correct"><i class="bi bi-check-circle${(r.status === 'Correct') ? '-fill' : ''}"></i></button><button square class="mark-incorrect-button"${(r.status === 'Incorrect') ? ' disabled' : ''} tooltip="Mark Incorrect"><i class="bi bi-x-circle${(r.status === 'Incorrect') ? '-fill' : ''}"></i></button>`;
        if (window.innerWidth >= 1000) {
          buttonGrid.addEventListener('mouseenter', () => {
            island(buttonGrid, buttonGrid.parentElement.children, 'response', {
              sourceId: String([...buttonGrid.parentElement.children].indexOf(buttonGrid)),
              id: `ID ${question.id}`,
              title: `Question ${question.number}`,
              subtitle: `${question.question}`,
              subtitleLatex: question.latex,
              description: question.description,
              attachments: question.images,
              lists: [
                {
                  title: 'Correct Answers',
                  items: answers.find(a => a.id === question.id)?.correct_answers
                },
                {
                  title: 'Incorrect Answers',
                  items: answers.find(a => a.id === question.id)?.incorrect_answers
                },
              ],
              activeItem: responseString,
            }, questions, answers);
          });
          buttonGrid.addEventListener('mouseleave', () => {
            island();
          });
        }
        if (hasResponsesSection || (((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && hasAwaitingSection)) {
          if (((r.status === 'Invalid Format') || (r.status === 'Unknown, Recorded')) && hasAwaitingSection) {
            awaitingSection.appendChild(buttonGrid);
          } else if (hasResponsesSection) {
            responsesSection.appendChild(buttonGrid);
          }
          const responseSegmentInput = buttonGrid.querySelector('.response-segment-input');
          const responseQuestionInput = buttonGrid.querySelector('.response-question-input');
          const responseResponseInput = buttonGrid.querySelector('.response-response-input');
          responseSegmentInput.addEventListener('click', (e) => {
            if (e.target.getAttribute('data-segment')) {
              document.querySelector(".filter-segment-input").value = e.target.getAttribute('data-segment');
              updateResponses();
            }
          });
          responseQuestionInput.addEventListener('click', (e) => {
            if (e.target.getAttribute('data-question')) {
              if (e.target.getAttribute('data-segment')) document.querySelector(".filter-segment-input").value = e.target.getAttribute('data-segment');
              document.querySelector(".filter-question-input").value = `"${e.target.getAttribute('data-question')}"`;
              updateResponses();
            }
          });
          if (isMatrix) responseResponseInput.addEventListener('click', () => ui.expandMatrix(isMatrix));
        }
      }
      var trend = trendingResponses.find(t => (t.segment === r.segment) && (t.question_id === r.question_id) && (t.response === responseString) && (t.status === r.status));
      if (trend) {
        trend.count++;
      } else {
        trendingResponses.push({
          single_response: r.id,
          segment: r.segment,
          question_id: r.question_id,
          response: r.response,
          status: r.status,
          count: 1
        });
      }
    });
    if (document.querySelector('.seat-code-reports')) {
      const reportsEl = document.querySelector('.seat-code-reports');
      const seatMap = new Map();
      for (const r of responses1) {
        if (!reportsEl) break;
        const code = r.seatCode;
        let agg = seatMap.get(code);
        if (!agg) {
          agg = {
            code,
            correct: 0,
            incorrect: 0,
            waiting: 0,
            other: 0,
            total: 0,
            responses: []
          };
          seatMap.set(code, agg);
        }
        if (r.status === 'Correct') {
          agg.correct++;
        } else if (r.status === 'Incorrect') {
          agg.incorrect++;
        } else if (r.status.includes('Recorded')) {
          agg.waiting++;
        } else {
          agg.other++;
        }
        agg.total++;
        agg.responses.push(r);
      }
      const periodInput = document.querySelector(".course-period-input")?.value;
      const periodInfo = courses.find(c => String(c.id) === periodInput);
      const periods = periodInfo ? JSON.parse(periodInfo.periods) : [];
      const filteredSeatCodes = [...seatMap.values()].filter(sc => periods.includes(Number(String(sc.code)[0])));
      if (document.getElementById('useRoster')?.checked) {
        const rosterPeriods = rosters.filter(r => periods.includes(Number(r.period)));
        const rosterSeats = (roster) => {
          const data = JSON.parse(roster.data);
          return new Set(data.map(s => Number(s.seatCode)));
        };
        if (rosterPeriods.length) reportsEl.appendChild(document.createElement('div'));
        rosterPeriods.forEach(roster => {
          const totalSet = rosterSeats(roster);
          const totalArr = [...totalSet];
          const registered = totalArr.filter(sc => {
            const seat = filteredSeatCodes.find(s => s.code === sc);
            return seat !== undefined;
          });
          const wrapper = document.createElement('div');
          wrapper.className = (rosterPeriods.length > 1)
            ? 'seat-code-report'
            : 'barcount-wrapper fill';
          const progHTML = `
                ${rosterPeriods.length > 1 ? `<b>Period ${roster.period}</b><div class="barcount-wrapper fill">` : ''}
                ${registered.length ? `<div class="barcount correct" style="width:${(registered.length / totalArr.length) * 100}%">
                    ${registered.length} Registered Student${registered.length > 1 ? 's' : ''}
                </div>` : ''}
                ${totalArr.length - registered.length ? `<div class="barcount other" style="width:${((totalArr.length - registered.length) / totalArr.length) * 100}%">
                    ${totalArr.length - registered.length} Unregistered Student${(totalArr.length - registered.length) > 1 ? 's' : ''}
                </div>` : ''}
                ${rosterPeriods.length > 1 ? `</div>` : ''}`;
          wrapper.innerHTML = progHTML;
          reportsEl.appendChild(wrapper);
          if (window.innerWidth >= 1000) {
            wrapper.addEventListener('mouseenter', () => {
              const data = JSON.parse(roster.data);
              island(wrapper, rosterPeriods, 'roster', {
                sourceId: String(roster.period),
                title: `Period ${roster.period}`,
                subtitle: `${registered.length}/${totalArr.length} Registered Students`,
                lists: [
                  {
                    title: 'Unregistered Students',
                    items: totalArr.filter(id => !registered.includes(id))
                      .map(id => {
                        const s = data.find(st => String(st.seatCode) === String(id));
                        return `${s.last}, ${s.first} (${id})`;
                      })
                  },
                  {
                    title: 'Registered Students',
                    items: totalArr.filter(id => registered.includes(id))
                      .map(id => {
                        const s = data.find(st => String(st.seatCode) === String(id));
                        return `${s.last}, ${s.first} (${id})`;
                      })
                  }
                ]
              }, filteredSeatCodes);
            });
            wrapper.addEventListener('mouseleave', () => island());
          }
        });
        if (rosterPeriods.length) reportsEl.appendChild(document.createElement('div'));
      }
      const sortVal = document.querySelector('#sort-report-responses [aria-selected="true"]')?.getAttribute('data-value');
      let sorted = filteredSeatCodes.slice();
      if (sortVal === 'seatCode') {
        sorted.sort((a, b) => Number(a.code) - Number(b.code));
      } else if (sortVal === 'studentName') {
        sorted.sort((a, b) => {
          const getName = (code) => {
            if (!document.getElementById('useRoster')?.checked) return 'Unknown';
            const roster = rosters.find(r => r.period === Number(String(code)[0]));
            if (!roster) return 'Unknown';
            const stu = JSON.parse(roster.data).find(s => String(s.seatCode) === String(code));
            return stu ? `${stu.last}, ${stu.first}` : 'Unknown';
          };
          return getName(a.code).localeCompare(getName(b.code));
        });
      }
      const hideIncorrect = document.getElementById('hideIncorrectAttempts')?.checked;
      const filterVal = document.querySelector('#filter-report-responses [aria-selected="true"]')?.getAttribute('data-value');
      for (const seat of sorted) {
        let seatResponses = seat.responses.slice().sort((a, b) => a.timestamp - b.timestamp);
        if (hideIncorrect) {
          const seenCorrect = new Set();
          seatResponses = seatResponses.filter(r => {
            const key = `${r.question_id}`;
            if (r.status === 'Correct') seenCorrect.add(key);
            return (r.status === 'Correct') || !seenCorrect.has(key);
          });
        }
        if (filterVal === 'first') {
          const minId = Math.min(...seatResponses.map(r => r.id));
          seatResponses = seatResponses.filter(r => r.id === minId);
        } else if (filterVal === 'last') {
          const maxId = Math.max(...seatResponses.map(r => r.id));
          seatResponses = seatResponses.filter(r => r.id === maxId);
        }
        let name = 'Unknown';
        if (document.getElementById('useRoster')?.checked) {
          const r = rosters.find(ro => ro.period === Number(String(seat.code)[0]));
          if (r) {
            const st = JSON.parse(r.data).find(s => String(s.seatCode) === String(seat.code));
            if (st) name = `${st.last}, ${st.first}`;
          }
        }
        const reportDiv = document.createElement('div');
        reportDiv.className = 'seat-code-report';
        reportDiv.setAttribute('report', `seat-code-${seat.code}`);
        const total = seatResponses.length || 1;
        const counts = {
          correct: seatResponses.filter(r => r.status === 'Correct').length,
          incorrect: seatResponses.filter(r => r.status === 'Incorrect').length,
          waiting: seatResponses.filter(r => r.status.includes('Recorded')).length,
          other: seatResponses.filter(r => (r.status !== 'Correct') && (r.status !== 'Incorrect') && !r.status.includes('Recorded')).length
        };
        const barHTML = `
            <b>${document.getElementById('useRoster')?.checked ?
            `${name} (${seat.code})` : seat.code}
                (${seatResponses.length} Response${seatResponses.length !== 1 ? 's' : ''})</b>
            <div class="barcount-wrapper">
                ${counts.correct ? `<div class="barcount correct" style="width:${(counts.correct / total) * 100}%">
                    ${counts.correct}</div>` : ''}
                ${counts.other ? `<div class="barcount other" style="width:${(counts.other / total) * 100}%">
                    ${counts.other}</div>` : ''}
                ${counts.waiting ? `<div class="barcount waiting" style="width:${(counts.waiting / total) * 100}%">
                    ${counts.waiting}</div>` : ''}
                ${counts.incorrect ? `<div class="barcount incorrect" style="width:${(counts.incorrect / total) * 100}%">
                    ${counts.incorrect}</div>` : ''}
            </div>`;
        reportDiv.innerHTML = barHTML;
        reportsEl.appendChild(reportDiv);
        const detailDiv = document.createElement('div');
        detailDiv.className = 'seat-code-report';
        detailDiv.setAttribute('report', `seat-code-${seat.code}`);
        detailDiv.innerHTML = `<div class="section detailed-report" id="seat-code-${seat.code}">Rendering...</div>`;
        reportsEl.appendChild(detailDiv);
      }
    }
    const stdDev = calculateStandardDeviation(timedResponses);
    // console.log("Standard Deviation:", stdDev);
    document.querySelectorAll('[data-time-taken]').forEach(d => {
      if (d.hasAttribute('time') && (Number(d.getAttribute('time')) > stdDev)) d.classList.add('disabled');
    });
    trendingResponses.filter(t => t.count > 1).forEach(r => {
      var responseString = r.response;
      var isMatrix = null;
      if (responseString.includes('[[')) {
        try {
          isMatrix = responseString;
          responseString = JSON.stringify(JSON.parse(r.response).map(innerArray => innerArray.map(numString => String(numString)))).replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']');
        } catch {
          isMatrix = null;
          if (storage.get("developer")) console.log(`Invalid matrix: ${r.response}`);
        }
      } else if (responseString.includes('[')) {
        try {
          var parsedResponse = JSON.parse(r.response);
          responseString = parsedResponse.join(', ');
        } catch {
          console.log(`Invalid JSON: ${r.response}`);
        }
      }
      const foundCourse = courses.find(course => String(course.id) === document.querySelector(".course-period-input")?.value);
      const foundSegment = segments.find(s => (String(s.id) === String(r.segment)) && (foundCourse ? (String(s.course) === String(foundCourse.id)) : true));
      const foundSegment2 = segments.find(s => (foundCourse ? (String(s.course) === String(foundCourse.id)) : false) && JSON.parse(s.question_ids || [])?.find(q => String(q.id) === String(r.question_id)));
      const dataSegment = foundSegment ? (foundSegment.id || r.segment) : (foundSegment2?.id || '-');
      const dataQuestion = questions.find(q => String(q.id) === String(r.question_id));
      var buttonGrid = document.createElement('div');
      buttonGrid.className = "button-grid inputs";
      buttonGrid.innerHTML = `<input type="text" autocomplete="off" class="response-id-input small" value="${r.single_response}" disabled hidden /><input type="text" autocomplete="off" class="response-segment-input small" value="${foundSegment ? (foundSegment.number || r.segment) : (foundSegment2?.number || '-')}" mockDisabled data-segment="${dataSegment}" /><input type="text" autocomplete="off" class="response-question-input small" value="${dataQuestion?.number}" mockDisabled data-segment="${dataSegment}" data-question="${dataQuestion?.number}" data-question-id="${dataQuestion?.id}" /><input type="text" autocomplete="off" class="response-question-id-input small" value="${dataQuestion.id}" disabled hidden /><textarea autocomplete="off" rows="1" class="response-response-input" value="${escapeHTML(responseString)}" ${isMatrix ? 'mockDisabled' : 'disabled'}>${escapeHTML(responseString)}</textarea><input type="text" autocomplete="off" class="response-count-input small" value="${r.count}" disabled /><button square class="mark-correct-button"${(r.status === 'Correct') ? ' disabled' : ''} tooltip="Mark Correct"><i class="bi bi-check-circle${(r.status === 'Correct') ? '-fill' : ''}"></i></button><button square class="mark-incorrect-button"${(r.status === 'Incorrect') ? ' disabled' : ''} tooltip="Mark Incorrect"><i class="bi bi-x-circle${(r.status === 'Incorrect') ? '-fill' : ''}"></i></button>`;
      if (window.innerWidth >= 1000) {
        buttonGrid.addEventListener('mouseenter', () => {
          var question = dataQuestion;
          island(buttonGrid, buttonGrid.parentElement.children, 'response', {
            sourceId: String([...buttonGrid.parentElement.children].indexOf(buttonGrid)),
            id: `ID ${question.id}`,
            title: `Question ${question.number}`,
            subtitle: `${question.question}`,
            subtitleLatex: question.latex,
            description: question.description,
            attachments: question.images,
            lists: [
              {
                title: 'Correct Answers',
                items: answers.find(a => a.id === question.id)?.correct_answers
              },
              {
                title: 'Incorrect Answers',
                items: answers.find(a => a.id === question.id)?.incorrect_answers
              },
            ],
            activeItem: responseString,
          }, questions, answers);
        });
        buttonGrid.addEventListener('mouseleave', () => {
          island();
        });
      }
      document.querySelector('.trendingResponses .section').appendChild(buttonGrid);
      document.querySelector('.trendingResponses .section .button-grid:last-child .response-segment-input').addEventListener('click', (e) => {
        if (e.target.getAttribute('data-segment')) {
          document.querySelector(".filter-segment-input").value = e.target.getAttribute('data-segment');
          updateResponses();
        }
      });
      document.querySelector('.trendingResponses .section .button-grid:last-child .response-question-input').addEventListener('click', (e) => {
        if (e.target.getAttribute('data-question')) {
          if (e.target.getAttribute('data-segment')) document.querySelector(".filter-segment-input").value = e.target.getAttribute('data-segment');
          document.querySelector(".filter-question-input").value = `"${e.target.getAttribute('data-question')}"`;
          updateResponses();
        }
      });
      if (isMatrix) document.querySelector('.trendingResponses .section .button-grid:last-child .response-response-input').addEventListener('click', () => ui.expandMatrix(isMatrix));
    });
    const responsesArchiveTab = document.querySelector('[data-archive-type="responses"]');
    if (responsesArchiveTab) {
      const responsesArchives = responsesArchiveTab.querySelector('.archives');
      const responsesArchivesList = responsesArchives.querySelector('.section');
      if (responses.length > 0) {
        responsesArchiveTab.querySelector('.no-archive').setAttribute('hidden', '');
        responsesArchives.removeAttribute('hidden');
      } else {
        responsesArchiveTab.querySelector('.no-archive').removeAttribute('hidden');
        responsesArchives.setAttribute('hidden', '');
      }
      responsesArchivesList.innerHTML = '';
      responses.sort((a, b) => a.order - b.order).forEach(response => {
        var buttonGrid = document.createElement('div');
        buttonGrid.className = "button-grid inputs";
        buttonGrid.setAttribute('archive-type', 'response');
        buttonGrid.dataset.archiveId = response.id;
        buttonGrid.innerHTML = `<button square data-select tooltip="Select Item"><i class="bi bi-circle"></i><i class="bi bi-circle-fill"></i></button>
        <div class="input-group rsmall">
          <div class="response-container space">
            <input type="text" class="response-id-input" value="${response.id}" disabled />
          </div>
        </div>
        <div class="input-group rsmall">
          <div class="response-container space">
            <input type="text" class="response-seat-code-input" value="${response.seatCode}" disabled />
          </div>
        </div>
        <div class="input-group small">
          <div class="response-container space">
            <input type="text" class="response-segment-question-input" value="${response.segment} / ${response.question_id}" disabled />
          </div>
        </div>
        <div class="input-group">
          <div class="response-container space">
            <textarea rows="1" class="response-response-input" value="${escapeHTML(response.response) || ''}" style="width: -webkit-fill-available;" disabled>${escapeHTML(response.response) || ''}</textarea>
          </div>
        </div>
        <div class="input-group vsmedium">
          <div class="response-container space">
            <input type="text" class="response-status-input" value="${response.status || ''}" disabled />
          </div>
        </div>
        <div class="input-group rsmall">
          <div class="response-container space">
            <input type="text" class="response-flagged-input" value="${response.flagged || ''}" disabled />
          </div>
        </div>
        <div class="input-group medium">
          <div class="response-container space">
            <input type="text" class="response-timestamp-input" value="${response.timestamp ? time.unixToString(response.timestamp) : ''}" disabled />
          </div>
        </div>
        <button square data-restore-item tooltip="Restore Item"><i class="bi bi-arrow-counterclockwise"></i></button>`;
        responsesArchivesList.appendChild(buttonGrid);
      });
      responsesArchivesList.querySelectorAll('[data-restore-item]').forEach(item => item.addEventListener('click', unarchiveModal));
    }
    expandedReports.forEach(er => {
      if (document.getElementById(er)) {
        document.getElementById(er).classList.remove('active');
        setTimeout(() => {
          document.getElementById(er).click();
        }, 1000);
      }
    });
    document.querySelectorAll('.mark-correct-button').forEach(a => a.addEventListener('click', markCorrect));
    document.querySelectorAll('.mark-incorrect-button').forEach(a => a.addEventListener('click', markIncorrect));
    document.querySelectorAll('[data-flag-response]').forEach(a => a.addEventListener('click', flagResponse));
    document.querySelectorAll('[data-unflag-response]').forEach(a => a.addEventListener('click', unflagResponse));
    document.querySelectorAll('[data-edit-reason]').forEach(a => a.addEventListener('click', editReason));
    document.querySelectorAll('[report]').forEach(a => a.addEventListener('click', toggleDetailedReport));
    document.querySelectorAll('[data-select]').forEach(a => a.addEventListener('click', toggleSelected));
    if (fromAwaitingScoring && !awaitingResponses.length && document.querySelector(".filter-segment-input")) {
      document.querySelector(".filter-segment-input").value = '';
      fromAwaitingScoring = false;
      updateResponses();
    }
    if (!loadedSegmentEditor && !loadedSegmentCreator) ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  function calculateTimeDifference(currentDate, previousTimestamp) {
    const lastResponseDate = new Date(previousTimestamp);
    return (currentDate - lastResponseDate) / 60000;
  }

  function formatTimeDifference(timeDifference) {
    if (timeDifference >= 1440) {
      const days = Math.floor(timeDifference / 1440);
      const hours = Math.floor((timeDifference % 1440) / 60);
      return `${days}d ${hours > 0 ? `${hours}h` : ''}`.trim();
    } else if (timeDifference >= 60) {
      const hours = Math.floor(timeDifference / 60);
      const minutes = Math.floor(timeDifference % 60);
      return `${hours}h ${minutes > 0 ? `${minutes}m` : ''}`.trim();
    } else {
      return `${Math.floor(timeDifference)} min${Math.floor(timeDifference) === 1 ? '' : 's'}`;
    }
  }

  function calculateStandardDeviation(arr) {
    if (arr.length === 0) return 0;
    const mean = arr.reduce((sum, value) => sum + value, 0) / arr.length;
    const variance = arr.reduce((sum, value) => {
      const diff = value - mean;
      return sum + diff * diff;
    }, 0) / arr.length;
    return Math.sqrt(variance);
  }

  function flagResponse() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/flag', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        question_id: this.parentElement.querySelector('.response-id-input').value,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Flagged response for review.", 3000, "success", "bi bi-flag-fill");
        if (actionRefreshes) {
          init();
        } else {
          const parent = this.parentElement;
          this.outerHTML = '<button square data-unflag-response tooltip="Unflag Response"><i class="bi bi-flag-fill"></i></button>';
          parent.querySelector('[data-unflag-response]')?.addEventListener('click', unflagResponse);
        }
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function unflagResponse() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/unflag', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        question_id: this.parentElement.querySelector('.response-id-input').value,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Unflagged response.", 3000, "success", "bi bi-flag-fill");
        if (actionRefreshes) {
          init();
        } else {
          const parent = this.parentElement;
          this.outerHTML = '<button square data-flag-response tooltip="Flag Response"><i class="bi bi-flag"></i></button>';
          parent.querySelector('[data-flag-response]')?.addEventListener('click', flagResponse);
        }
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function markCorrect() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/mark_correct', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        question_id: this.parentElement.querySelector('.response-question-id-input').value,
        single_response: this.parentElement.querySelector('.response-id-input').value,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully updated status.", 3000, "success", "bi bi-check-lg");
        noReloadCourse = true;
        keepSegment = document.querySelector(".filter-segment-input").value;
        fromAwaitingScoring = (document.querySelector('.awaitingResponses .section') && Array.from(document.querySelector('.awaitingResponses .section').children).includes(this.parentElement)) ? true : false;
        if (actionRefreshes) {
          init();
        } else {
          const parent = this.parentElement;
          parent.querySelector('.mark-correct-button')?.setAttribute('disabled', '');
          if (parent.querySelector('.mark-correct-button i')) parent.querySelector('.mark-correct-button i').classList = 'bi bi-check-circle-fill';
          parent.querySelector('.mark-incorrect-button')?.removeAttribute('disabled');
          if (parent.querySelector('.mark-incorrect-button i')) parent.querySelector('.mark-incorrect-button i').classList = 'bi bi-x-circle';
        }
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  async function aiGradeSelected() {
    if (!active) return;
    const responseIds = [...new Set([...document.querySelectorAll('.responses .section .selected .response-id-input, .awaitingResponses .section .selected .response-id-input')]
      .map(input => input.value)
      .filter(Boolean))];
    if (!responseIds.length) {
      ui.toast("Select one or more responses.", 3000, "error", "bi bi-exclamation-triangle-fill");
      return;
    }
    const button = document.querySelector('[data-ai-grade-selected]');
    button?.setAttribute('disabled', '');
    try {
      const result = await fetch(domain + '/ai_grade_responses', {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          usr: storage.get("usr"),
          pwd: storage.get("pwd"),
          response_ids: responseIds,
        }),
      });
      const payload = await result.json().catch(() => ({}));
      if (!result.ok) throw new Error(payload.error || payload.message || "API error");
      ui.toast(payload.message, 4000, "success", "bi bi-robot");
      noReloadCourse = true;
      keepSegment = document.querySelector(".filter-segment-input")?.value || null;
      await init();
    } catch (error) {
      console.error(error);
      ui.toast(error.message || "Unable to grade the selected responses.", 5000, "error", "bi bi-exclamation-triangle-fill");
      if (error.message === "Access denied.") auth.admin(init);
    } finally {
      button?.removeAttribute('disabled');
    }
  }

  function markIncorrect() {
    if (!active) return;
    const response = responses.find(r => String(r.id) === this.parentElement.querySelector('.response-id-input').value);
    const previousReason = (Object.keys(lastMarkedQuestion).length && (String(lastMarkedQuestion.question_id) === this.parentElement.querySelector('.response-question-id-input').value)) ? lastMarkedQuestion.reason : '';
    ui.modal({
      title: 'Add Reason',
      body: '<p>Add a reason that this response is incorrect.</p>',
      input: {
        type: 'text',
        placeholder: 'Take the derivative of x^2 before multiplying.',
        defaultValue: response?.likely_incorrect_reason || previousReason,
        selectAll: true,
      },
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: (inputValue) => {
            markIncorrectConfirm(inputValue, this);
          },
          close: true,
        },
      ],
    });
  }

  function markIncorrectConfirm(reason, e) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/mark_incorrect', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        question_id: e.parentElement.querySelector('.response-question-id-input').value,
        single_response: e.parentElement.querySelector('.response-id-input').value,
        reason: reason
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully updated status.", 3000, "success", "bi bi-check-lg");
        lastMarkedQuestion = {
          question_id: e.parentElement.querySelector('.response-question-id-input').value,
          single_response: e.parentElement.querySelector('.response-id-input').value,
          reason: reason
        };
        noReloadCourse = true;
        keepSegment = document.querySelector(".filter-segment-input").value;
        fromAwaitingScoring = (document.querySelector('.awaitingResponses .section') && Array.from(document.querySelector('.awaitingResponses .section').children).includes(e.parentElement)) ? true : false;
        if (actionRefreshes) {
          init();
        } else {
          const parent = e.parentElement;
          parent.querySelector('.mark-incorrect-button')?.setAttribute('disabled', '');
          if (parent.querySelector('.mark-incorrect-button i')) parent.querySelector('.mark-incorrect-button i').classList = 'bi bi-x-circle-fill';
          parent.querySelector('.mark-correct-button')?.removeAttribute('disabled');
          if (parent.querySelector('.mark-correct-button i')) parent.querySelector('.mark-correct-button i').classList = 'bi bi-check-circle';
        }
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function editReason() {
    if (!active) return;
    ui.modal({
      title: 'Edit Reason',
      body: '<p>Edit your reason that this response is incorrect.</p>',
      input: {
        type: 'text',
        placeholder: responses.find(r => String(r.id) === this.parentElement.querySelector('.response-id-input').value).reason || '',
        defaultValue: responses.find(r => String(r.id) === this.parentElement.querySelector('.response-id-input').value).reason || '',
      },
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: (inputValue) => {
            markIncorrectConfirm(inputValue, this);
          },
          close: true,
        },
      ],
    });
  }

  function toggleSpeedMode() {
    if (!active) return;
    if (loadedSegmentCreator) return createSegment();
    if (!speed) {
      ui.view("speed");
      document.querySelector(".speed-mode-starting-question")?.focus();
      document.querySelector(".speed-mode-starting-question")?.setSelectionRange(0, document.querySelector(".speed-mode-starting-question")?.value.length);
      return;
    }
    speed = false;
    document.querySelector('[data-speed] .bi-lightning-charge').style.display = "block";
    document.querySelector('[data-speed] .bi-lightning-charge-fill').style.display = "none";
  }

  function updateSpeedModeSegments() {
    document.querySelector(".speed-mode-segments").innerHTML = '';
    segments.forEach(segment => {
      var option = document.createElement('option');
      option.value = segment.id;
      option.innerHTML = segment.name;
      if (params.segment && (params.segment === String(segment.id))) option.selected = true;
      document.querySelector(".speed-mode-segments").appendChild(option);
    });
  }

  function updateSpeedModeStartingQuestion() {
    const lastQuestionId = (questions.length > 0) ? questions.sort((a, b) => a.id - b.id)[questions.length - 1]?.id : -1;
    document.querySelector(".speed-mode-starting-question-id").value = ((lastQuestionId !== undefined && lastQuestionId !== null) ? lastQuestionId : -1) + 1;
    document.querySelector(".speed-mode-starting-question-id").min = ((lastQuestionId !== undefined && lastQuestionId !== null) ? lastQuestionId : -1) + 1;
    document.querySelector(".speed-mode-starting-question").value = String(questions.sort((a, b) => a.id - b.id)[questions.length - 1]?.number || questions.sort((a, b) => a.id - b.id)[questions.length - 1]?.id || 0).replace(/(\d+)([a-z]*)$/, (match, num, suffix) => {
      return !suffix ? (parseInt(num, 10) + 1).toString() : ((suffix === 'z') ? ((parseInt(num, 10) + 1) + 'a') : (num + String.fromCharCode(suffix.charCodeAt(0) + 1)));
    });
  }

  function enableSpeedMode() {
    ui.view();
    speed = true;
    document.querySelector('[data-speed] .bi-lightning-charge').style.display = "none";
    document.querySelector('[data-speed] .bi-lightning-charge-fill').style.display = "block";
    var segmentId = 0;
    var startingQuestionId = null;
    var startingQuestion = null;
    if (!document.querySelector(".speed-mode-segments") && !document.querySelector(".speed-mode-starting-question-id")) return;
    if (document.querySelector(".speed-mode-segments")) segmentId = document.querySelector(".speed-mode-segments").value;
    if (loadedSegmentEditor) segmentId = loadedSegment?.id;
    if (document.querySelector(".speed-mode-starting-question-id")) {
      startingQuestionId = document.querySelector(".speed-mode-starting-question-id").value;
      startingQuestion = document.querySelector(".speed-mode-starting-question").value;
    }
    renderSpeedPond(segmentId, startingQuestionId, startingQuestion);
  }

  function disableSpeedMode() {
    ui.view();
    speed = false;
    document.querySelector('[data-speed] .bi-lightning-charge').style.display = "block";
    document.querySelector('[data-speed] .bi-lightning-charge-fill').style.display = "none";
    ui.modeless(`<i class="bi bi-check2-circle"></i>`, "Speed Mode Ended");
  }

  async function renderSpeedPond(segment = 0, startingQuestionId, startingQuestion) {
    if (!active) return;
    if (storage.get("developer")) console.log('Rendering speed pond:', segment, startingQuestionId, startingQuestion);
    const url = `/admin/upload?segment=${segment}${(startingQuestionId && startingQuestion) ? `&startingQuestionId=${startingQuestionId}&startingQuestion=${startingQuestion}` : ''}&w=${window.outerWidth}&h=${window.outerHeight}&t=${window.screenY}&l=${window.screenX}`;
    const width = 600;
    const height = 645;
    const left = (window.screen.width / 2) - (width / 2);
    const top = (window.screen.height / 2) - (height / 2);
    const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
    const newWindow = window.open(url, '_blank', windowFeatures);
    ui.modeless(`<i class="bi bi-window-stack"></i>`, "Speed Mode Started", "Waiting for window to close...", true);
    let uploadSuccessful = false;
    let endingQuestionId = startingQuestionId || null;
    let endingQuestion = startingQuestion || null;
    window.addEventListener('message', (event) => {
      if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
      if (event.data && (String(event.data) === 'uploadSuccess')) {
        uploadSuccessful = true;
        // init();
      } else if (event.data && String(event.data).includes(';+;')) {
        [endingQuestionId, endingQuestion] = event.data.split(';+;');
      } else if (event.data === 'exitToCourse') {
        window.location.href = '/admin/';
      }
    }, false);
    const checkWindowClosed = setInterval(async function () {
      if (newWindow && newWindow.closed) {
        clearInterval(checkWindowClosed);
        if (uploadSuccessful) {
          ui.modeless(`<i class="bi bi-cloud-upload"></i>`, "Uploaded");
          if (storage.get("developer")) console.log('Uploaded speed mode question:', endingQuestionId, endingQuestion);
          if (endingQuestionId && endingQuestion) {
            renderSpeedPond(segment, Number(endingQuestionId) + 1, endingQuestion.replace(/(\d+)(-?)([A-Za-z]*)$/, (_, num, dash, suffix) => {
              if (!suffix) return (parseInt(num, 10) + 1).toString() + dash;
              if (suffix.toLowerCase() === 'z') return (parseInt(num, 10) + 1).toString() + dash + ((suffix === 'Z') ? 'A' : 'a');
              return num + dash + String.fromCharCode(suffix.charCodeAt(0) + 1);
            }));
          } else {
            renderSpeedPond(segment);
          }
          await init()
            .catch(error => {
              if (storage.get("developer")) {
                alert(`Error @ admin.js: ${error.message}`);
              } else {
                ui.reportBugModal(null, String(error.stack));
              }
            });
          if ((segment === 0) && endingQuestionId) addExistingQuestion(endingQuestionId);
        } else {
          init();
        }
        disableSpeedMode();
      }
    }, 1000);
  }

  async function renderSyllabusPond() {
    if (!active) return;
    await save(null, true)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    const url = '/admin/upload?syllabus=' + document.querySelector(".course-period-input").value;
    const width = 600;
    const height = 217;
    const left = (window.screen.width / 2) - (width / 2);
    const top = (window.screen.height / 2) - (height / 2);
    const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
    const newWindow = window.open(url, '_blank', windowFeatures);
    let uploadSuccessful = false;
    window.addEventListener('message', (event) => {
      if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
      if (event.data === 'uploadSuccess') uploadSuccessful = true;
    }, false);
    const checkWindowClosed = setInterval(function () {
      if (newWindow && newWindow.closed) {
        clearInterval(checkWindowClosed);
        if (uploadSuccessful) {
          ui.modeless(`<i class="bi bi-cloud-upload"></i>`, "Uploaded");
        } else {
          ui.modeless(`<i class="bi bi-exclamation-triangle"></i>`, "Upload Cancelled");
        }
        init();
      }
    }, 1000);
  }

  async function renderAnnouncementPond(platform) {
    if (!active) return;
    if (!platform) return;
    await save(null, true)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    const url = '/admin/upload?course=' + document.querySelector(".course-period-input").value + '&platform=' + platform;
    const width = 600;
    const height = 217;
    const left = (window.screen.width / 2) - (width / 2);
    const top = (window.screen.height / 2) - (height / 2);
    const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
    const newWindow = window.open(url, '_blank', windowFeatures);
    let uploadSuccessful = false;
    window.addEventListener('message', (event) => {
      if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
      if (event.data === 'uploadSuccess') uploadSuccessful = true;
    }, false);
    const checkWindowClosed = setInterval(function () {
      if (newWindow && newWindow.closed) {
        clearInterval(checkWindowClosed);
        if (uploadSuccessful) {
          ui.modeless(`<i class="bi bi-cloud-upload"></i>`, "Uploaded");
        } else {
          ui.modeless(`<i class="bi bi-exclamation-triangle"></i>`, "Upload Cancelled");
        }
        init();
      }
    }, 1000);
  }

  function sortSegmentsDue() {
    if (!active) return;
    document.querySelector(".sort-segments-types").value = 'due';
    return ui.view("sort-segments");
  }

  function sortSegmentsIncreasing() {
    if (!active) return;
    document.querySelector(".sort-segments-types").value = 'az';
    return ui.view("sort-segments");
  }

  function sortSegmentsDecreasing() {
    if (!active) return;
    document.querySelector(".sort-segments-types").value = 'za';
    return ui.view("sort-segments");
  }

  async function sortSegments(event, sortAs) {
    if (!active) return;
    await settingsPush('sort-segments', sortAs || document.querySelector(".sort-segments-types").value)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    await save(null, true)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ admin.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    var updatedSegments = [...segments];
    switch (sortAs || document.querySelector(".sort-segments-types").value) {
      case 'az':
        updatedSegments.sort((a, b) => {
          const nameA = String(a.number);
          const nameB = String(b.number);
          const numA = parseInt(nameA.match(/\d+/) ? nameA.match(/\d+/)[0] : '0');
          const numB = parseInt(nameB.match(/\d+/) ? nameB.match(/\d+/)[0] : '0');
          const alphaA = (nameA.match(/[a-zA-Z]+/) || [''])[0];
          const alphaB = (nameB.match(/[a-zA-Z]+/) || [''])[0];
          if (numA !== numB) return numA - numB;
          if (alphaA < alphaB) return -1;
          if (alphaA > alphaB) return 1;
          return 0;
        });
        break;
      case 'za':
        updatedSegments.sort((a, b) => {
          const nameA = String(a.number);
          const nameB = String(b.number);
          const numA = parseInt(nameA.match(/\d+/) ? nameA.match(/\d+/)[0] : '0');
          const numB = parseInt(nameB.match(/\d+/) ? nameB.match(/\d+/)[0] : '0');
          const alphaA = (nameA.match(/[a-zA-Z]+/) || [''])[0];
          const alphaB = (nameB.match(/[a-zA-Z]+/) || [''])[0];
          if (numA !== numB) return numA - numB;
          if (alphaA < alphaB) return -1;
          if (alphaA > alphaB) return 1;
          return 0;
        });
        updatedSegments.reverse();
        break;
      default:
        updatedSegments.sort((a, b) => {
          const dueA = a.due ? new Date(a.due) : null;
          const dueB = b.due ? new Date(b.due) : null;
          if (!dueA && dueB) return 1;
          if (dueA && !dueB) return -1;
          if (!dueA && !dueB) return 0;
          if (dueA < dueB) return -1;
          if (dueA > dueB) return 1;
          return 0;
        });
        break;
    }
    for (let i = 0; i < updatedSegments.length; i++) {
      updatedSegments[i].order = i;
    }
    ui.setUnsavedChanges(true);
    if (sortAs) return updatedSegments;
    fetch(domain + '/segments', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        segments: updatedSegments,
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(c => {
        ui.setUnsavedChanges(false);
        segments = c;
        updateSegments();
        ui.view();
        ui.toast("Successfully sorted segments.", 3000, "success", "bi bi-sort-down");
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  document.querySelectorAll('[sort-segment-questions-increasing]').forEach(a => a.addEventListener('click', sortSegmentQuestionsIncreasing));
  document.querySelectorAll('[sort-segment-questions-decreasing]').forEach(a => a.addEventListener('click', sortSegmentQuestionsDecreasing));
  document.querySelectorAll('[sort-segment-questions-number-increasing]').forEach(a => a.addEventListener('click', sortSegmentQuestionsNumberIncreasing));
  document.querySelectorAll('[sort-segment-questions-number-decreasing]').forEach(a => a.addEventListener('click', sortSegmentQuestionsNumberDecreasing));

  function sortSegmentQuestionsIncreasing() {
    if (!active) return;
    sortSegmentQuestions('19');
  }

  function sortSegmentQuestionsDecreasing() {
    if (!active) return;
    sortSegmentQuestions('91');
  }

  function sortSegmentQuestionsNumberIncreasing() {
    if (!active) return;
    sortSegmentQuestions('az');
  }

  function sortSegmentQuestionsNumberDecreasing() {
    if (!active) return;
    sortSegmentQuestions('za');
  }

  function sortSegmentQuestions(type) {
    if (!active) return;
    var updatedQuestions = [...document.getElementById("question-list").children].filter(q => q.classList.contains('question'));
    switch (type) {
      case '19':
        updatedQuestions.sort((a, b) => Number((a.querySelector('data-swapy-item') ? a.querySelector('data-swapy-item').getAttribute('data-swapy-item') : a.id).split('question-list-')[1]) - Number((b.querySelector('data-swapy-item') ? b.querySelector('data-swapy-item').getAttribute('data-swapy-item') : b.id).split('question-list-')[1]));
        break;
      case '91':
        updatedQuestions.sort((a, b) => Number((b.querySelector('data-swapy-item') ? b.querySelector('data-swapy-item').getAttribute('data-swapy-item') : b.id).split('question-list-')[1]) - Number((a.querySelector('data-swapy-item') ? a.querySelector('data-swapy-item').getAttribute('data-swapy-item') : a.id).split('question-list-')[1]));
        break;
      case 'az':
        updatedQuestions.sort((a, b) => {
          const nameA = a.querySelector('.small input').value;
          const nameB = b.querySelector('.small input').value;
          const numA = parseInt(nameA.match(/\d+/) ? nameA.match(/\d+/)[0] : '0');
          const numB = parseInt(nameB.match(/\d+/) ? nameB.match(/\d+/)[0] : '0');
          const alphaA = (nameA.match(/[a-zA-Z]+/) || [''])[0];
          const alphaB = (nameB.match(/[a-zA-Z]+/) || [''])[0];
          if (numA !== numB) return numA - numB;
          if (alphaA < alphaB) return -1;
          if (alphaA > alphaB) return 1;
          return 0;
        });
        break;
      case 'za':
        updatedQuestions.sort((a, b) => {
          const nameA = a.querySelector('.small input').value;
          const nameB = b.querySelector('.small input').value;
          const numA = parseInt(nameA.match(/\d+/) ? nameA.match(/\d+/)[0] : '0');
          const numB = parseInt(nameB.match(/\d+/) ? nameB.match(/\d+/)[0] : '0');
          const alphaA = (nameA.match(/[a-zA-Z]+/) || [''])[0];
          const alphaB = (nameB.match(/[a-zA-Z]+/) || [''])[0];
          if (numA !== numB) return numA - numB;
          if (alphaA < alphaB) return -1;
          if (alphaA > alphaB) return 1;
          return 0;
        });
        updatedQuestions.reverse();
        break;
      default:
        break;
    }
    var updatedQuestionsString = `<div class="button-grid inputs">
      <div class="input-group">
        <label>Question</label>
      </div>
      <div class="input-group small">
        <label>As</label>
      </div>
      <div square hidden-spacer></div>
    </div>`;
    for (let i = 0; i < updatedQuestions.length; i++) {
      updatedQuestions[i].querySelectorAll('input').forEach(input => {
        input.setAttribute('value', input.value);
      });
      updatedQuestionsString += updatedQuestions[i].outerHTML;
    }
    document.getElementById("question-list").innerHTML = updatedQuestionsString;
    document.querySelectorAll('.edit-existing-question-button').forEach(a => a.addEventListener('click', editExistingQuestion));
    document.querySelectorAll('.remove-existing-question-button').forEach(a => a.addEventListener('click', removeExistingQuestion));
    document.getElementById("add-existing-question-button").disabled = (document.getElementById("add-question-input").children.length === 0) ? true : false;
    if (draggableQuestionList) draggableQuestionList.destroy();
    draggableQuestionList = createSwapy(document.getElementById("question-list"), {
      animation: 'none'
    });
    draggableQuestionList.onSwapEnd(() => {
      ui.setUnsavedChanges(true);
    });
    ui.setUnsavedChanges(true);
    ui.reloadUnsavedInputs();
  }

  async function toggleDetailedReport() {
    if (!active || !this.getAttribute('report') || !document.getElementById(this.getAttribute('report'))) return;
    document.getElementById(this.getAttribute('report')).classList.toggle('active');
    await renderDetailedReport(this.getAttribute('report'));
    syncExpandAllReportsButton();
  }

  function syncExpandAllReportsButton() {
    if (!active) return;
    expandedReports = [];
    document.querySelectorAll('.detailed-report.active').forEach(dr => expandedReports.push(dr.id));
    var openReports = document.querySelectorAll('.detailed-report.active');
    if (openReports.length > 0) {
      document.querySelector('[data-expand-reports] .bi-chevron-bar-expand').style.display = "none";
      document.querySelector('[data-expand-reports] .bi-chevron-bar-contract').style.display = "block";
    } else {
      document.querySelector('[data-expand-reports] .bi-chevron-bar-expand').style.display = "block";
      document.querySelector('[data-expand-reports] .bi-chevron-bar-contract').style.display = "none";
    }
  }

  function toggleAllReports() {
    if (!active) return;
    var reports = document.querySelectorAll('.detailed-report');
    var openReports = document.querySelectorAll('.detailed-report.active');
    reports.forEach(report => {
      (openReports.length > 0) ? report.classList.remove('active') : report.classList.add('active');
      renderDetailedReport(report.id);
    });
    syncExpandAllReportsButton();
  }

  function renderDetailedReport(reportSlug) {
    const detailedReportElement = document.getElementById(reportSlug);
    if (!active || !reportSlug || !detailedReportElement || (detailedReportElement.innerText !== 'Rendering...')) return;
    var detailedReport = '';
    if (storage.get("developer")) console.log('Rendering detailed report for', reportSlug);
    if (reportSlug.startsWith('seat-code-')) {
      const getElementById = id => document.getElementById(id);
      const getValue = className => document.querySelector(`.${className}`)?.value ?? '';
      const querySelector = sel => document.querySelector(sel);
      const querySelectorAll = sel => document.querySelectorAll(sel);
      const courseId = getValue('course-period-input');
      const course = courses.find(c => String(c.id) === courseId);
      const coursePeriods = course ? JSON.parse(course.periods) : [];
      const segmentFilter = getValue('filter-segment-input');
      const filterQuestion = getValue('filter-question-input');
      const sortSeat = getValue('filter-seat-input');
      const hideIncorrect = getElementById('hideIncorrectAttempts')?.checked;
      const courseMap = new Map(courses.map(c => [String(c.id), c]));
      const segmentMap = new Map(segments.map(s => [String(s.id), s]));
      const questionMap = new Map(questions.map(q => [String(q.id), q]));
      let responses1 = responses
        .filter(r => coursePeriods.includes(Number(String(r.seatCode)[0])))
        .filter(r => {
          if (!segmentFilter) return true;
          const seg = segmentMap.get(String(r.segment));
          if (!seg) return false;
          const belongsToCourse = !courseId || (String(seg.course) === courseId);
          if (!belongsToCourse) return false;
          return (seg.id || r.segment) === segmentFilter;
        })
        .filter(r => {
          const q = questionMap.get(String(r.question_id));
          if (!q) return false;
          const num = q.number ?? '';
          if (filterQuestion.startsWith('"')) return num === filterQuestion.replaceAll('"', '');
          return num.startsWith(filterQuestion);
        })
        .filter(r => String(r.seatCode).startsWith(sortSeat))
        .sort((a, b) => {
          if (a.flagged && !b.flagged) return -1;
          if (!a.flagged && b.flagged) return 1;
          return b.id - a.id;
        });
      const seatCodes = [];
      responses1.forEach(r => {
        if (!querySelector('.seat-code-reports')) return;
        const existing = seatCodes.find(s => s.code === r.seatCode);
        if (existing) {
          if (r.status === 'Correct') {
            existing.correct++;
          } else if (r.status === 'Incorrect') {
            existing.incorrect++;
          } else if (r.status.includes('Recorded')) {
            existing.waiting++;
          } else {
            existing.other++;
          }
          existing.total++;
          existing.responses.push(r);
        } else {
          seatCodes.push({
            code: r.seatCode,
            correct: (r.status === 'Correct') ? 1 : 0,
            incorrect: (r.status === 'Incorrect') ? 1 : 0,
            waiting: r.status.includes('Recorded') ? 1 : 0,
            other: ((r.status !== 'Correct') && (r.status !== 'Incorrect') && !r.status.includes('Recorded')) ? 1 : 0,
            total: 1,
            responses: [r]
          });
        }
      });
      const seatCode = seatCodes.find(s => (`seat-code-${s.code}`) === reportSlug);
      if (!seatCode) return;
      let seatCodeResponses = seatCode.responses.sort((a, b) => a.timestamp - b.timestamp);
      if (hideIncorrect) seatCodeResponses = seatCodeResponses.filter((r, _, arr) => {
        return (r.status === 'Correct') || !arr.some(o => (o.question_id === r.question_id) && (o.status === 'Correct'));
      });
      const filterMode = querySelector('#filter-report-responses [aria-selected="true"]')?.getAttribute('data-value');
      if (filterMode === 'first') {
        seatCodeResponses = seatCodeResponses.filter(r => r.id === Math.min(...seatCodeResponses.filter(x => (x.seatCode === r.seatCode) && (x.question_id === r.question_id)).map(x => x.id)));
      } else if (filterMode === 'last') {
        seatCodeResponses = seatCodeResponses.filter(r => r.id === Math.max(...seatCodeResponses.filter(x => (x.seatCode === r.seatCode) && (x.question_id === r.question_id)).map(x => x.id)));
      }
      seatCodeResponses.forEach(r => {
        const currentDate = new Date(r.timestamp);
        let timeTaken = 'N/A';
        const sameSeat = responses1
          .filter(a => a.seatCode === r.seatCode)
          .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        const lastIdx = sameSeat.findIndex(a => new Date(a.timestamp) >= currentDate) - 1;
        const lastResp = lastIdx >= 0 ? sameSeat[lastIdx] : null;
        if (lastResp) {
          const diff = calculateTimeDifference(currentDate, lastResp.timestamp);
          timeTaken = formatTimeDifference(diff);
        }
        const q = questionMap.get(String(r.question_id));
        const seg = segmentMap.get(String(r.segment));
        const segNum = seg?.number ?? (segments.find(s => s.question_ids?.includes(String(r.question_id)))?.number) ?? r.segment;
        const statusClass = r.status === 'Correct' ? 'correct' : r.status === 'Incorrect' ? 'incorrect' : r.status.includes('Recorded') ? 'waiting' : 'other';
        if (q?.number) detailedReport += `
          <div class="detailed-report-question">
            <div class="color">
              <span class="color-box ${statusClass}"></span>
              <span class="color-name">
                Segment ${segNum} #${q.number}
                <p class="showonhover"> (${time.unixToString(r.timestamp)})</p>:
                ${escapeHTML(r.response)}
              </span>
            </div>
            <div class="color">
              <span class="color-name">${timeTaken}</span>
              <span class="color-box ${statusClass}"></span>
            </div>
          </div>`;
      });
      const reportContainer = querySelector('#detailed-report');
      if (reportContainer) reportContainer.innerHTML = detailedReport;
    } else if (reportSlug.startsWith('segment-')) {
      const filterQuestionInput = document.querySelector(".filter-question-input");
      const filterSeatInput = document.querySelector(".filter-seat-input");
      const coursePeriodInput = document.querySelector(".course-period-input");
      const hideIncorrectChk = document.getElementById('hideIncorrectAttempts');
      const hideUnansweredChk = document.getElementById('hideUnanswered');
      const useRosterChk = document.getElementById('useRoster');
      const hideIncorrectChecked = () => hideIncorrectChk?.checked;
      const useRosterChecked = () => useRosterChk?.checked;
      const filterReportBtn = document.querySelector('#filter-report-responses [aria-selected="true"]');
      const responseFilterMode = () => filterReportBtn?.getAttribute('data-value');
      const sortReportBtn = document.querySelector('#sort-report-responses [aria-selected="true"]');
      const sortReportMode = () => sortReportBtn?.getAttribute('data-value');
      const segmentIdFromSlug = reportSlug.split('segment-')[1];
      const segment = segments.find(s => String(s.id) === segmentIdFromSlug);
      if (!segment) return;
      const segmentQuestionIds = JSON.parse(segment.question_ids);
      const segmentQuestionObjs = segmentQuestionIds
        .map(qId => questions.find(q => String(q.id) === String(qId.id)))
        .filter(Boolean);
      function getCurrentCourse() {
        const course = courses.find(c => String(c.id) === coursePeriodInput?.value);
        return course ? {
          obj: course,
          periods: JSON.parse(course.periods)
        } : null;
      }
      const currentCourse = getCurrentCourse();
      function getRosterForSeat(seatCode) {
        if (!useRosterChecked()) return null;
        const period = Number(String(seatCode)[0]);
        return rosters.find(r => r.period === period) || null;
      }
      function getStudentName(seatCode) {
        const roster = getRosterForSeat(seatCode);
        if (!roster) return "Unknown";
        const student = JSON.parse(roster.data).find(s => String(s.seatCode) === String(seatCode));
        return student ? `${student.last}, ${student.first}` : "Unknown";
      }
      segmentQuestionObjs.forEach(question => {
        let qResponses = responses
          .filter(r => {
            if (!currentCourse) return false;
            const period = Number(String(r.seatCode)[0]);
            return currentCourse.periods.includes(period);
          })
          .filter(r => String(r.segment) === String(segment.id))
          .filter(r => r.question_id === question.id)
          .filter(r => String(r.seatCode).startsWith(filterSeatInput?.value ?? ''));
        if (hideIncorrectChecked()) {
          const hasCorrect = new Set(
            qResponses
              .filter(r => r.status === 'Correct')
              .map(r => r.question_id)
          );
          qResponses = qResponses.filter(r => (r.status === 'Correct') || !hasCorrect.has(r.question_id));
        }
        const mode = responseFilterMode();
        if ((mode === 'first') || (mode === 'last')) {
          const map = new Map();
          for (const r of qResponses) {
            const key = `${r.seatCode}|${r.question_id}`;
            const cur = map.get(key);
            if (!cur) {
              map.set(key, r);
            } else {
              const replace = ((mode === 'first') && r.id < cur.id) || ((mode === 'last') && r.id > cur.id);
              if (replace) map.set(key, r);
            }
          }
          qResponses = Array.from(map.values());
        }
        const sortMode = sortReportMode();
        if (sortMode === 'seatCode') {
          qResponses.sort((a, b) => a.seatCode - b.seatCode);
        } else if (sortMode === 'studentName') {
          const getName = sc => useRosterChecked() ? getStudentName(sc) : 'Unknown';
          qResponses.sort((a, b) => getName(a.seatCode).localeCompare(getName(b.seatCode)));
        }
        let detailedReportHTML = '';
        for (const r of qResponses) {
          const name = useRosterChecked() ? getStudentName(r.seatCode) : 'Unknown';
          const currentDate = new Date(r.timestamp);
          const sameSeatResponses = responses
            .filter(x => {
              const c = getCurrentCourse();
              return c && c.periods.includes(Number(String(x.seatCode)[0]));
            })
            .filter(x => {
              const input = document.querySelector(".filter-segment-input")?.value;
              if (!input) return true;
              const seg = segments.find(s => String(s.id) === String(x.segment));
              if (!seg) return false;
              const segCourseMatch = !currentCourse || String(seg.course) === String(currentCourse.obj.id);
              const segQuestionMatch = JSON.parse(seg.question_ids || []).some(q => String(q.id) === String(x.question_id));
              return segCourseMatch && segQuestionMatch;
            })
            .filter(x => {
              const q = questions.find(q => String(q.id) === String(x.question_id));
              if (!q) return false;
              const val = filterQuestionInput?.value ?? '';
              return val.startsWith('"') ? q.number === val.replaceAll('"', '') : q.number.startsWith(val);
            })
            .filter(x => String(x.seatCode).startsWith(filterSeatInput?.value ?? ''))
            .sort((a, b) => {
              if (a.flagged && !b.flagged) return -1;
              if (!a.flagged && b.flagged) return 1;
              return b.id - a.id;
            })
            .filter(x => x.seatCode === r.seatCode)
            .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
          const lastIdx = sameSeatResponses.findIndex(a => new Date(a.timestamp) >= currentDate) - 1;
          const lastResp = lastIdx >= 0 ? sameSeatResponses[lastIdx] : null;
          let timeTaken = 'N/A';
          if (lastResp) {
            const diffMs = currentDate - new Date(lastResp.timestamp);
            const secs = Math.floor(diffMs / 1000) % 60;
            const mins = Math.floor(diffMs / 60000) % 60;
            const hrs = Math.floor(diffMs / 3600000);
            timeTaken = `${hrs ? hrs + 'h ' : ''}${mins}m ${secs}s`;
          }
          const statusClass = r.status === 'Correct' ? 'correct' : r.status === 'Incorrect' ? 'incorrect' : r.status.includes('Recorded') ? 'waiting' : 'other';
          detailedReportHTML += `
            <div class="detailed-report-question">
              <div class="color">
                <span class="color-box ${statusClass}"></span>
                <span class="color-name">
                  ${useRosterChecked()
              ? `${name} (${r.seatCode})`
              : r.seatCode}
                  <p class="showonhover"> (${time.unixToString(r.timestamp)})</p>: ${escapeHTML(r.response)}
                </span>
              </div>
              <div class="color">
                <span class="color-name">${timeTaken}</span>
                <span class="color-box ${statusClass}"></span>
              </div>
            </div>`;
        }
        const totalResponses = qResponses.length || 1;
        let unansweredStudents = 0;
        if (useRosterChecked() && (filterReportBtn?.getAttribute('data-value') !== 'all') && !hideUnansweredChk?.checked) {
          const rostersInCourse = rosters.filter(r => currentCourse?.periods.includes(r.period));
          const allSeatCodes = [...new Set(rostersInCourse.flatMap(r => JSON.parse(r.data).map(s => Number(s.seatCode))))];
          if (allSeatCodes.length) {
            const answered = [...new Set(qResponses.map(r => r.seatCode).filter(sc => allSeatCodes.includes(sc)))].length;
            unansweredStudents = allSeatCodes.length - answered;
          }
        }
        const total = qResponses.length + unansweredStudents;
        const correctCnt = qResponses.filter(r => r.status === 'Correct').length;
        const incorrectCnt = qResponses.filter(r => r.status === 'Incorrect').length;
        const waitingCnt = qResponses.filter(r => r.status.includes('Recorded')).length;
        const otherCnt = qResponses.filter(r => (r.status !== 'Correct') && (r.status !== 'Incorrect') && !r.status.includes('Recorded')).length + unansweredStudents;
        const barHTML = `
          <div class="barcount-wrapper">
            ${correctCnt ? `<div class="barcount correct" style="width:calc(${correctCnt / total}*100%)">${correctCnt}</div>` : ''}
            ${otherCnt ? `<div class="barcount other"  style="width:calc(${otherCnt / total}*100%)">${otherCnt}</div>` : ''}
            ${waitingCnt ? `<div class="barcount waiting" style="width:calc(${waitingCnt / total}*100%)">${waitingCnt}</div>` : ''}
            ${incorrectCnt ? `<div class="barcount incorrect" style="width:calc(${incorrectCnt / total}*100%)">${incorrectCnt}</div>` : ''}
          </div>`;
        detailedReport += `
          <div class="detailed-report-question"${qResponses.length ? ` report="segment-${segmentIdFromSlug}-question-${question.id}"` : ''}>
            <b>Question ${question.number} (${qResponses.length} Response${qResponses.length !== 1 ? 's' : ''})</b>
            ${barHTML}
          </div>
          ${qResponses.length ? `<div class="section detailed-report" id="segment-${segmentIdFromSlug}-question-${question.id}">${detailedReportHTML}</div>` : ''}`;
      });
    } else if (reportSlug.startsWith('question-')) {
      const $courseInput = document.querySelector(".course-period-input");
      const $segmentFilterInput = document.querySelector(".filter-segment-input");
      const $filterQuestionInput = document.querySelector(".filter-question-input");
      const $filterSeatInput = document.querySelector(".filter-seat-input");
      const $hideIncorrectChk = document.getElementById('hideIncorrectAttempts');
      const $useRosterChk = document.getElementById('useRoster');
      const $responseSortSel = document.querySelector('#sort-report-responses [aria-selected="true"]');
      const $responseFilterSel = document.querySelector('#filter-report-responses [aria-selected="true"]');
      const courseMap = new Map(courses.map(c => [String(c.id), c]));
      const segmentMap = new Map(segments.map(s => [String(s.id), s]));
      const questionMap = new Map(questions.map(q => [String(q.id), q]));
      const currentCourse = $courseInput?.value ? courseMap.get($courseInput.value) : null;
      let filteredSegments = segments.filter(s => String(s.course) === String(currentCourse?.id));
      if ($segmentFilterInput?.value) filteredSegments = filteredSegments.filter(s => String(s.id) === $segmentFilterInput.value);
      const qNumCache = new Map();
      function getQuestionNumber(q) {
        if (!qNumCache.has(q.id)) qNumCache.set(q.id, q.number);
        return qNumCache.get(q.id);
      }
      const courseQuestions = [];
      filteredSegments.forEach(seg => {
        const segQIds = JSON.parse(seg.question_ids);
        segQIds.forEach(qIdObj => {
          const qId = String(qIdObj.id);
          const q = questionMap.get(qId);
          if (!q) return;
          const sortVal = $filterQuestionInput?.value ?? '';
          const matches = sortVal.startsWith('"') ? getQuestionNumber(q) === sortVal.replaceAll('"', '') : getQuestionNumber(q).startsWith(sortVal);
          if (matches) courseQuestions.push(q);
        });
      });
      const question = courseQuestions.find(q => `question-${q.id}` === reportSlug);
      if (!question) return;
      let validPeriods = [];
      if (currentCourse) {
        try {
          validPeriods = JSON.parse(currentCourse.periods).map(Number);
        } catch (e) { }
      }
      let questionResponses = responses.filter(r => r.question_id === question.id);
      if (validPeriods.length) questionResponses = questionResponses.filter(r => validPeriods.includes(Number(String(r.seatCode)[0])));
      if ($filterSeatInput?.value) questionResponses = questionResponses.filter(r => String(r.seatCode).startsWith($filterSeatInput.value));
      if ($hideIncorrectChk?.checked) {
        const hasCorrect = new Set();
        questionResponses.forEach(r => {
          if (r.status === 'Correct') hasCorrect.add(r.question_id);
        });
        questionResponses = questionResponses.filter(r => (r.status === 'Correct') || !hasCorrect.has(r.question_id));
      }
      const filterMode = $responseFilterSel?.getAttribute('data-value');
      if ((filterMode === 'first') || (filterMode === 'last')) {
        const map = new Map();
        questionResponses.forEach(r => {
          const key = `${r.seatCode}|${r.question_id}`;
          const existing = map.get(key);
          if (!existing) {
            map.set(key, r);
          } else {
            const better = (filterMode === 'first') ? r.id < existing.id ? r : existing : r.id > existing.id ? r : existing;
            map.set(key, better);
          }
        });
        questionResponses = Array.from(map.values());
      }
      const sortMode = $responseSortSel?.getAttribute('data-value');
      if (sortMode === 'seatCode') {
        questionResponses.sort((a, b) => a.seatCode - b.seatCode);
      } else if (sortMode === 'studentName') {
        const rosterCache = new Map();
        function getStudentName(seatCode) {
          const period = Number(String(seatCode)[0]);
          if (!rosterCache.has(period)) {
            const roster = rosters.find(r => r.period === period);
            rosterCache.set(period, roster ? JSON.parse(roster.data) : null);
          }
          const data = rosterCache.get(period);
          if (!data) return 'Unknown';
          const stu = data.find(s => String(s.seatCode) === String(seatCode));
          return stu ? `${stu.last}, ${stu.first}` : 'Unknown';
        }
        questionResponses.sort((a, b) => {
          const nameA = $useRosterChk?.checked ? getStudentName(a.seatCode) : 'Unknown';
          const nameB = $useRosterChk?.checked ? getStudentName(b.seatCode) : 'Unknown';
          return nameA.localeCompare(nameB);
        });
      }
      function calculateTimeDifference(current, previous) {
        return new Date(current) - new Date(previous);
      }
      function formatTimeDifference(diffMs) {
        const sec = Math.floor(diffMs / 1000) % 60;
        const min = Math.floor(diffMs / 60000) % 60;
        const hr = Math.floor(diffMs / 3600000);
        return `${hr}h ${min}m ${sec}s`;
      }
      questionResponses.forEach(r => {
        let name = 'Unknown';
        if ($useRosterChk?.checked) {
          const period = Number(String(r.seatCode)[0]);
          const roster = rosters.find(rt => rt.period === period);
          if (roster) {
            const stu = JSON.parse(roster.data).find(s => String(s.seatCode) === String(r.seatCode));
            if (stu) name = `${stu.last}, ${stu.first}`;
          }
        }
        const sameResponses = responses
          .filter(res => {
            if (validPeriods.length && !validPeriods.includes(Number(String(res.seatCode)[0]))) return false;
            if ($segmentFilterInput?.value && String(res.segment) !== $segmentFilterInput.value) return false;
            const qNum = getQuestionNumber(questionMap.get(String(res.question_id)));
            const sortVal = $filterQuestionInput?.value ?? '';
            const matches = sortVal.startsWith('"') ? qNum === sortVal.replaceAll('"', '') : qNum.startsWith(sortVal);
            if (!matches) return false;
            if ($filterSeatInput?.value && !String(res.seatCode).startsWith($filterSeatInput.value)) return false;
            return true;
          })
          .filter(res => Number(res.seatCode) === Number(r.seatCode))
          .sort((a, b) => {
            if (a.flagged && !b.flagged) return -1;
            if (!a.flagged && b.flagged) return 1;
            return b.id - a.id;
          })
          .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        const lastIdx = sameResponses.findIndex(s => new Date(s.timestamp) >= new Date(r.timestamp)) - 1;
        const lastRes = lastIdx >= 0 ? sameResponses[lastIdx] : null;
        let timeTaken = 'N/A';
        if (lastRes) {
          const diff = calculateTimeDifference(r.timestamp, lastRes.timestamp);
          timeTaken = formatTimeDifference(diff);
        }
        const statusClass = r.status === 'Correct' ? 'correct' : r.status === 'Incorrect' ? 'incorrect' : r.status.includes('Recorded') ? 'waiting' : 'other';
        detailedReport += `
          <div class="detailed-report-question">
            <div class="color">
              <span class="color-box ${statusClass}"></span>
              <span class="color-name">
                ${$useRosterChk?.checked ? `${name} (${r.seatCode})` : r.seatCode}
                <p class="showonhover"> (${time.unixToString(r.timestamp)})</p>: ${escapeHTML(r.response)}
              </span>
            </div>
            <div class="color">
              <span class="color-name">${timeTaken}</span>
              <span class="color-box ${statusClass}"></span>
            </div>
          </div>`;
      });
    }
    detailedReportElement.innerHTML = detailedReport || 'Failed to render.';
    document.querySelectorAll('[report]').forEach(a => a.addEventListener('click', toggleDetailedReport));
  }

  function updateQuestionReports() {
    const expandedReports = [...document.querySelectorAll('.detailed-report.active')].map(dr => dr.id);
    if (!document.querySelector('.question-reports') || !questions.length) return;
    const reportsEl = document.querySelector('.question-reports');
    reportsEl.innerHTML = '';
    const courseInput = document.querySelector(".course-period-input");
    const course = courses.find(c => courseInput && String(c.id) === courseInput.value);
    const segmentFilter = document.querySelector(".filter-segment-input")?.value;
    const filterQuestionVal = document.querySelector(".filter-question-input")?.value;
    const sortSeatVal = document.querySelector(".filter-seat-input")?.value;
    const hideIncorrect = document.getElementById('hideIncorrectAttempts').checked;
    const hideUnanswered = document.getElementById('hideUnanswered').checked;
    const useRoster = document.getElementById('useRoster').checked;
    const reportMode = document
      .querySelector('#filter-report-responses [aria-selected="true"]')
      .getAttribute('data-value');
    const sortMode = document
      .querySelector('#sort-report-responses [aria-selected="true"]')
      .getAttribute('data-value');
    const courseSegments = segments.filter(s => String(s.course) === String(course?.id) && (!segmentFilter || String(s.id) === segmentFilter));
    let courseQuestions = [];
    for (const seg of courseSegments) {
      const ids = JSON.parse(seg.question_ids);
      if (filterQuestionVal?.startsWith('"')) {
        const target = filterQuestionVal.replaceAll('"', '');
        ids.forEach(qid => {
          const q = questions.find(q => String(q.id) === String(qid.id));
          if (q && q.number === target) courseQuestions.push(q);
        });
      } else {
        const prefix = filterQuestionVal ?? '';
        ids.forEach(qid => {
          const q = questions.find(q => String(q.id) === String(qid.id));
          if (q && q.number.startsWith(prefix)) courseQuestions.push(q);
        });
      }
    }
    courseQuestions = courseQuestions
      .filter(q => filterQuestionVal?.startsWith('"') ? q.number === filterQuestionVal.replaceAll('"', '') : q.number.startsWith(filterQuestionVal ?? ''))
      .sort((a, b) => document.querySelector(".filter-segment-input")?.value ? 0 : a.id - b.id);
    for (const question of courseQuestions) {
      let qResponses = responses.filter(r => r.question_id === question.id);
      if (courseInput) {
        const periodSet = new Set(JSON.parse(courses.find(c => String(c.id) === courseInput.value).periods).map(Number));
        qResponses = qResponses.filter(r =>
          periodSet.has(Number(String(r.seatCode)[0])) &&
          String(r.seatCode).startsWith(sortSeatVal ?? '')
        );
      }
      if (hideIncorrect) {
        const seen = new Set();
        qResponses = qResponses.filter(r => {
          const key = `${r.question_id}-${r.seatCode}`;
          if (r.status === 'Correct') {
            seen.add(key);
            return true;
          }
          if (seen.has(key)) return false;
          return true;
        });
      }
      if (reportMode === 'first') {
        const minId = new Map();
        qResponses.forEach(r => {
          const key = `${r.question_id}-${r.seatCode}`;
          if (!minId.has(key) || r.id < minId.get(key)) minId.set(key, r.id);
        });
        qResponses = qResponses.filter(r => r.id === minId.get(`${r.question_id}-${r.seatCode}`));
      } else if (reportMode === 'last') {
        const maxId = new Map();
        qResponses.forEach(r => {
          const key = `${r.question_id}-${r.seatCode}`;
          if (!maxId.has(key) || r.id > maxId.get(key)) maxId.set(key, r.id);
        });
        qResponses = qResponses.filter(r => r.id === maxId.get(`${r.question_id}-${r.seatCode}`));
      }
      if (sortMode === 'seatCode') {
        qResponses.sort((a, b) => a.seatCode - b.seatCode);
      } else if ((sortMode === 'studentName') && useRoster) {
        const rosterCache = new Map();
        qResponses.sort((a, b) => {
          const periodA = Number(String(a.seatCode)[0]);
          const periodB = Number(String(b.seatCode)[0]);
          const getName = (seat, period) => {
            if (!rosterCache.has(period)) {
              const r = rosters.find(ro => ro.period === period);
              rosterCache.set(period, r ? JSON.parse(r.data) : []);
            }
            const student = rosterCache.get(period).find(s => String(s.seatCode) === String(seat));
            return student ? `${student.last}, ${student.first}` : 'Unknown';
          };
          const nameA = getName(a.seatCode, periodA);
          const nameB = getName(b.seatCode, periodB);
          return nameA.localeCompare(nameB);
        });
      }
      let total = qResponses.length || 1;
      let unanswered = 0;
      if (useRoster && (reportMode !== 'all') && !hideUnanswered) {
        const coursePeriods = new Set(JSON.parse(courses.find(c => String(c.id) === courseInput?.value)?.periods).map(Number));
        const relevantRosters = rosters.filter(r => coursePeriods.has(r.period));
        const allStudents = new Set(relevantRosters.flatMap(r => JSON.parse(r.data).map(s => Number(s.seatCode))));
        if (allStudents.size) {
          const answered = new Set(qResponses.map(r => r.seatCode).filter(sc => allStudents.has(sc)));
          unanswered = allStudents.size - answered.size;
          total = qResponses.length + unanswered;
        }
      }
      const correct = qResponses.filter(r => r.status === 'Correct').length;
      const other = qResponses.filter(r => (r.status !== 'Correct') && (r.status !== 'Incorrect') && !r.status.includes('Recorded')).length;
      const waiting = qResponses.filter(r => r.status.includes('Recorded')).length;
      const incorrect = qResponses.filter(r => r.status === 'Incorrect').length;
      const bar = (cls, count) => count ? `<div class="barcount ${cls}" style="width: calc(${count / total} * 100%)">${count}</div>` : '';
      reportsEl.insertAdjacentHTML('beforeend',
        `<div class="detailed-report-question"${qResponses.length ? ` report="question-${question.id}"` : ''}>
          <b>Question ${question.number} (${qResponses.length} Response${qResponses.length !== 1 ? 's' : ''})</b>
          <div class="barcount-wrapper">
            ${bar('correct', correct)}
            ${bar('other', other + unanswered)}
            ${bar('waiting', waiting)}
            ${bar('incorrect', incorrect)}
          </div>
        </div>
        ${qResponses.length ? `<div class="section detailed-report" id="question-${question.id}">Rendering...</div>` : ''}`
      );
    }
    expandedReports.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.remove('active');
        setTimeout(() => el.click(), 1000);
      }
    });
    document.querySelectorAll('[report]').forEach(a => a.addEventListener('click', toggleDetailedReport));
    if (!loadedSegmentEditor && !loadedSegmentCreator) ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  function addExistingQuestion(question) {
    if (!active) return;
    var div = document.createElement('div');
    var inner = document.createElement('div');
    div.classList = "button-grid inputs question";
    inner.classList = "button-grid";
    if (typeof question === 'string') var addingQuestion = questions.find(q => String(q.id) === String(question));
    if (loadedSegment && (typeof question === 'string') && JSON.parse(loadedSegment.question_ids).find(q => String(q.id) === String(question))) {
      if (!addingQuestion) return;
      document.getElementById("add-question-input").value = addingQuestion.id;
      div.id = `question-list-${addingQuestion.id}`;
      div.setAttribute("data-swapy-slot", `question-list-${addingQuestion.id}`);
      inner.setAttribute("data-swapy-item", `question-list-${addingQuestion.id}`);
      inner.innerHTML = `<div class="drag" data-swapy-handle><i class="bi bi-grip-vertical"></i></div>
      <div class="input-group">
        <div class="question-container space">
          <input type="text" data-question-id="${addingQuestion.id}" value="ID ${addingQuestion.id} #${addingQuestion.number} - ${addingQuestion.question}" disabled>
        </div>
      </div>
      <div class="input-group small">
        <div class="question-container space">
          <input type="text" value="${JSON.parse(loadedSegment.question_ids).find(q => String(q.id) === String(question)).name}">
        </div>
      </div>
      <button class="edit-existing-question-button space" square tooltip="Edit Question"><i class="bi bi-pencil"></i></button>
      <button class="remove-existing-question-button space" square tooltip="Remove Question"><i class="bi bi-trash"></i></button>`;
      if (window.innerWidth >= 1000) {
        inner.addEventListener('mouseenter', () => {
          var question = addingQuestion;
          island(inner, null, 'question', {
            sourceId: String(question.id),
            id: `ID ${question.id}`,
            title: `Question ${question.number}`,
            subtitle: `${question.question}`,
            subtitleLatex: question.latex,
            description: question.description,
            attachments: question.images,
            lists: questions.find(q1 => String(q1.stem) === String(question.id)) ? [] : [
              {
                title: 'Correct Answers',
                items: answers.find(a => a.id === question.id)?.correct_answers
              },
              {
                title: 'Incorrect Answers',
                items: answers.find(a => a.id === question.id)?.incorrect_answers
              },
            ],
          }, answers);
        });
        inner.addEventListener('mouseleave', () => {
          island();
        });
      }
    } else if (loadedSegmentCreator && (typeof question === 'string')) {
      if (!addingQuestion) return;
      document.getElementById("add-question-input").value = addingQuestion.id;
      div.id = `question-list-${addingQuestion.id}`;
      div.setAttribute("data-swapy-slot", `question-list-${addingQuestion.id}`);
      inner.setAttribute("data-swapy-item", `question-list-${addingQuestion.id}`);
      inner.innerHTML = `<div class="drag" data-swapy-handle><i class="bi bi-grip-vertical"></i></div>
      <div class="input-group">
        <div class="question-container space">
          <input type="text" data-question-id="${addingQuestion.id}" value="ID ${addingQuestion.id} #${addingQuestion.number} - ${addingQuestion.question}" disabled>
        </div>
      </div>
      <div class="input-group small">
        <div class="question-container space">
          <input type="text" value="${addingQuestion.number}">
        </div>
      </div>
      <button class="edit-existing-question-button space" square tooltip="Edit Question"><i class="bi bi-pencil"></i></button>
      <button class="remove-existing-question-button space" square tooltip="Remove Question"><i class="bi bi-trash"></i></button>`;
      if (window.innerWidth >= 1000) {
        inner.addEventListener('mouseenter', () => {
          var question = addingQuestion;
          island(inner, null, 'question', {
            sourceId: String(question.id),
            id: `ID ${question.id}`,
            title: `Question ${question.number}`,
            subtitle: `${question.question}`,
            subtitleLatex: question.latex,
            description: question.description,
            attachments: question.images,
            lists: questions.find(q1 => String(q1.stem) === String(question.id)) ? [] : [
              {
                title: 'Correct Answers',
                items: answers.find(a => a.id === question.id)?.correct_answers
              },
              {
                title: 'Incorrect Answers',
                items: answers.find(a => a.id === question.id)?.incorrect_answers
              },
            ],
          }, answers);
        });
        inner.addEventListener('mouseleave', () => {
          island();
        });
      }
    } else if (this) {
      if (!document.getElementById("add-question-input").selectedOptions[0]) return;
      var questionId = document.getElementById("add-question-input").value;
      if (!document.getElementById(`question-list-${questionId}`)) {
        div.id = `question-list-${questionId}`;
        div.setAttribute("data-swapy-slot", `question-list-${questionId}`);
        inner.setAttribute("data-swapy-item", `question-list-${questionId}`);
        inner.innerHTML = `<div class="drag" data-swapy-handle><i class="bi bi-grip-vertical"></i></div>
      <div class="input-group">
        <div class="question-container space">
          <input type="text" data-question-id="${questionId}" value="${document.getElementById("add-question-input").selectedOptions[0].innerHTML}" disabled>
        </div>
      </div>
      <div class="input-group small">
        <div class="question-container space">
          <input type="text" value="${document.getElementById("add-question-input").selectedOptions[0].innerHTML.split('#')[1].split(' ')[0]}">
        </div>
      </div>
      <button class="edit-existing-question-button space" square tooltip="Edit Question"><i class="bi bi-pencil"></i></button>
      <button class="remove-existing-question-button space" square tooltip="Remove Question"><i class="bi bi-trash"></i></button>`;
        if (window.innerWidth >= 1000) {
          inner.addEventListener('mouseenter', () => {
            var question = questions.find(q => String(q.id) === String(questionId));
            island(inner, null, 'question', {
              sourceId: String(question.id),
              id: `ID ${question.id}`,
              title: `Question ${question.number}`,
              subtitle: `${question.question}`,
              subtitleLatex: question.latex,
              description: question.description,
              attachments: question.images,
              lists: questions.find(q1 => String(q1.stem) === String(question.id)) ? [] : [
                {
                  title: 'Correct Answers',
                  items: answers.find(a => a.id === question.id)?.correct_answers
                },
                {
                  title: 'Incorrect Answers',
                  items: answers.find(a => a.id === question.id)?.incorrect_answers
                },
              ],
            }, answers);
          });
          inner.addEventListener('mouseleave', () => {
            island();
          });
        }
      }
      document.getElementById("add-question-input").removeChild(document.getElementById("add-question-input").selectedOptions[0]);
      if (document.getElementById(`question-list-${questionId}`)) return;
    } else {
      var newQuestion = document.getElementById("add-question-input").children[document.getElementById("add-question-input").children.length - 1];
      div.id = `question-list-${newQuestion.value}`;
      div.setAttribute("data-swapy-slot", `question-list-${newQuestion.value}`);
      inner.setAttribute("data-swapy-item", `question-list-${newQuestion.value}`);
      inner.innerHTML = `<div class="drag" data-swapy-handle><i class="bi bi-grip-vertical"></i></div>
      <div class="input-group">
        <div class="question-container space">
          <input type="text" data-question-id="${newQuestion.value}" value="${newQuestion.innerHTML}" disabled>
        </div>
      </div>
      <div class="input-group small">
        <div class="question-container space">
          <input type="text" value="${newQuestion.innerHTML.split('#')[1].split(' ')[0]}">
        </div>
      </div>
      <button class="edit-existing-question-button space" square tooltip="Edit Question"><i class="bi bi-pencil"></i></button>
      <button class="remove-existing-question-button space" square tooltip="Remove Question"><i class="bi bi-trash"></i></button>`;
      document.getElementById("add-question-input").removeChild(document.getElementById("add-question-input").children[document.getElementById("add-question-input").children.length - 1]);
    }
    div.appendChild(inner);
    document.getElementById("question-list").appendChild(div);
    document.querySelectorAll('.edit-existing-question-button').forEach(a => a.addEventListener('click', editExistingQuestion));
    document.querySelectorAll('.remove-existing-question-button').forEach(a => a.addEventListener('click', removeExistingQuestion));
    document.getElementById("add-existing-question-button").disabled = (document.getElementById("add-question-input").children.length === 0) ? true : false;
    if (draggableQuestionList) draggableQuestionList.destroy();
    draggableQuestionList = createSwapy(document.getElementById("question-list"), {
      animation: 'none'
    });
    draggableQuestionList.onSwapEnd(() => {
      ui.setUnsavedChanges(true);
    });
    ui.setUnsavedChanges(true);
    ui.reloadUnsavedInputs();
  }

  function editExistingQuestion() {
    if (!active) return;
    if (ui.unsavedChanges) return ui.toast("You have unsaved changes. Please save or discard them before editing questions.", 3000, "error", "bi bi-exclamation-triangle-fill");
    const url = `/admin/questions?segment=${loadedSegment.id}&question=${(this?.parentElement?.parentElement?.querySelector('[data-swapy-item]')?.getAttribute('data-swapy-item') || this?.parentElement?.parentElement?.id)?.split('question-list-')[1]}`;
    const width = window.outerWidth;
    const height = window.outerHeight;
    const left = window.screenLeft;
    const top = window.screenTop;
    const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
    const newWindow = window.open(url, '_blank', windowFeatures);
    window.addEventListener('message', (event) => {
      if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
    }, false);
    const checkWindowClosed = setInterval(async function () {
      if (newWindow && newWindow.closed) {
        clearInterval(checkWindowClosed);
        window.location.reload();
      }
    }, 1000);
  }

  function removeExistingQuestion() {
    if (!active) return;
    const option = document.createElement("option");
    option.value = this.parentElement.querySelector('input').dataset.questionId;
    option.innerHTML = this.parentElement.querySelector('input').value;
    document.getElementById("add-question-input").appendChild(option);
    this.parentElement.parentElement.remove();
    let select = document.getElementById("add-question-input");
    let options = Array.from(select.options);
    options.sort((a, b) => a.value.localeCompare(b.value));
    select.innerHTML = "";
    options.forEach(option => select.add(option));
    document.getElementById("add-existing-question-button").disabled = (document.getElementById("add-question-input").children.length === 0) ? true : false;
    ui.setUnsavedChanges(true);
    ui.reloadUnsavedInputs();
  }

  function createSegment(event = null, exitToCourse = false) {
    if (!active) return;
    const course = document.querySelector(".course-period-input");
    const number = document.querySelector(".segment-number-input");
    const name = document.querySelector(".segment-name-input");
    const due = document.querySelector(".segment-due-date-input").value || null;
    course.classList.remove("attention");
    number.classList.remove("attention");
    name.classList.remove("attention");
    if (!course.value) {
      course.classList.add("attention");
      return course.focus();
    } else if (!number.value) {
      number.classList.add("attention");
      return number.focus();
    } else if (!name.value) {
      name.classList.add("attention");
      return name.focus();
    }
    document.querySelector("#create-button").disabled = true;
    document.querySelector("#create-and-exit-button").disabled = true;
    const question_ids = JSON.stringify(Array.from(document.querySelectorAll('.question')).filter(q => (q.querySelectorAll('input')[1].value.length > 0) && (q.querySelectorAll('input')[1].value != ' ')).map(q => {
      return {
        name: q.querySelectorAll('input')[1].value,
        id: q.querySelectorAll('input')[0].dataset.questionId
      };
    }));
    ui.toast(loadedSegmentEditor ? "Updating segment..." : "Creating segment...", 3000, "info", loadedSegmentEditor ? "bi bi-floppy-fill" : "bi bi-plus-circle-fill");
    ui.setUnsavedChanges(true);
    fetch(domain + '/segment', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        segment: {
          course: course.value,
          number: number.value,
          name: name.value,
          due,
          question_ids,
          editing_segment: loadedSegmentEditor ? new URLSearchParams(window.location.search).get('segment') : null,
        },
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then((r) => {
        ui.setUnsavedChanges(false);
        ui.toast(loadedSegmentEditor ? "Segment updated successfully." : "Segment created successfully.", 3000, "success", "bi bi-check-circle-fill");
        if (exitToCourse) {
          window.location.href = '/admin/';
        } else {
          editSegment(null, loadedSegmentEditor ? loadedSegment.id : (r.id || null));
        }
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function loadSegmentEditor() {
    // if (loadedSegmentEditor) return;
    var segment = new URLSearchParams(window.location.search).get('segment');
    if (!segment) {
      loadedSegmentCreator = true;
      document.querySelector('[data-delete-segment]')?.remove();
      document.querySelector('[data-archive-segment]')?.remove();
      document.querySelector('[edit-segment-questions]')?.remove();
      ui.setUnsavedChanges(false);
      ui.reloadUnsavedInputs();
      return;
    }
    loadedSegment = segments.find(s => String(s.id) === String(segment));
    if (!loadedSegment) {
      loadedSegmentCreator = true;
      ui.toast(`Segment ${String(segment)} not found.`, 3000, "error", "bi bi-exclamation-triangle-fill");
      document.querySelector('[data-delete-segment]')?.remove();
      document.querySelector('[data-archive-segment]')?.remove();
      document.querySelector('[edit-segment-questions]')?.remove();
      ui.setUnsavedChanges(false);
      ui.reloadUnsavedInputs();
      return;
    }
    loadedSegmentEditor = true;
    active = true;
    document.querySelector(".course-period-input").value = loadedSegment.course;
    document.querySelector(".segment-number-input").value = loadedSegment.number;
    document.querySelector(".segment-name-input").value = loadedSegment.name;
    document.querySelector(".segment-due-date-input").value = loadedSegment.due;
    document.getElementById("question-list").innerHTML = '';
    JSON.parse(loadedSegment.question_ids).filter((item, index, self) => index === self.findIndex((t) => (t.id === item.id))).forEach(q => addExistingQuestion(q.id));
    document.getElementById("create-button").innerText = "Save";
    document.getElementById("create-and-exit-button").innerText = "Save and Exit";
    document.querySelector('[data-delete-segment]')?.addEventListener('click', deleteSegmentConfirm);
    document.querySelector('[edit-segment-questions]')?.addEventListener('click', () => {
      if (ui.unsavedChanges) return ui.toast("You have unsaved changes. Please save or discard them before editing questions.", 3000, "error", "bi bi-exclamation-triangle-fill");
      const url = `/admin/questions?segment=${loadedSegment.id}`;
      const width = window.outerWidth;
      const height = window.outerHeight;
      const left = window.screenLeft;
      const top = window.screenTop;
      const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
      const newWindow = window.open(url, '_blank', windowFeatures);
      window.addEventListener('message', (event) => {
        if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
      }, false);
      const checkWindowClosed = setInterval(async function () {
        if (newWindow && newWindow.closed) {
          clearInterval(checkWindowClosed);
          window.location.reload();
        }
      }, 1000);
    });
    ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  function deleteSegmentConfirm() {
    ui.modal({
      title: 'Delete Segment',
      body: '<p>Are you sure you want to delete this segment? This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Delete',
          class: 'submit-button',
          onclick: () => {
            deleteSegment();
          },
          close: true,
        },
      ],
    });
  }

  function deleteSegment() {
    ui.setUnsavedChanges(true);
    fetch(domain + '/segment', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        segment: loadedSegment.id,
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Segment deleted successfully.", 3000, "success", "bi bi-trash-fill");
        window.location.href = '/admin/';
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function newCourseModal(inputValues) {
    if (!active) return;
    ui.modal({
      title: 'New Course',
      body: '<p>Create a new course to add segments to.</p>',
      inputs: [{
        type: 'text',
        placeholder: 'Name',
        defaultValue: inputValues[0] || '',
      },
      {
        type: 'number',
        placeholder: 'Assign to a period?',
        defaultValue: inputValues[1] || '',
        min: 1,
        max: 9,
      }],
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: (inputValues) => {
            newCourse(inputValues, this);
          },
          close: true,
        },
      ],
    });
  }

  function newCourse(inputValues) {
    if (!active) return;
    if (!inputValues[0]) {
      ui.toast("Please enter a course name.", 3000, "error", "bi bi-exclamation-triangle-fill");
      return newCourseModal(inputValues);
    }
    if (inputValues[1]) inputValues[1] = Number(inputValues[1]);
    if (inputValues[1] && ((inputValues[1] < 1) || (inputValues[1] > 9) || !Number.isInteger(inputValues[1]))) {
      ui.toast("This period is not possible.", 3000, "error", "bi bi-exclamation-triangle-fill");
      return newCourseModal(inputValues);
    }
    if (inputValues[1] && courses.find(course => JSON.parse(course.periods).includes(Number(inputValues[1])))) {
      ui.toast(`This period has been taken by course ${courses.find(course => JSON.parse(course.periods).includes(Number(inputValues[1]))).name}.`, 3000, "error", "bi bi-exclamation-triangle-fill");
      return newCourseModal(inputValues);
    }
    ui.toast("Creating course...", 3000, "info", "bi bi-plus-circle-fill");
    ui.setUnsavedChanges(true);
    fetch(domain + '/course', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        course: {
          name: inputValues[0],
          period: inputValues[1],
        },
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Course created successfully.", 3000, "success", "bi bi-check-circle-fill");
        return window.location.href = '/admin/';
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function removeAllSegmentsDueDates() {
    if (!active) return;
    const course = courses.find(c => document.querySelector(".course-period-input") ? (String(c.id) === document.querySelector(".course-period-input").value) : null);
    if (!course) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/due_dates', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        course_id: course.id
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Segments due dates removed successfully.", 3000, "success", "bi bi-calendar-minus");
        return window.location.href = '/admin/';
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function clearResponsesConfirm1() {
    if (!active) return;
    ui.modal({
      title: 'Clear Responses?',
      body: '<p>This will clear all responses (excluding marked answers) from this course. This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: () => {
            clearResponsesConfirm2();
          },
          close: true,
        },
      ],
    });
  }

  function clearResponsesConfirm2() {
    if (!active) return;
    ui.modal({
      title: 'Clear Responses?',
      body: '<p>Are you sure? This will clear all responses (excluding marked answers) from this course. This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: () => {
            clearResponsesConfirm3();
          },
          close: true,
        },
      ],
    });
  }

  function clearResponsesConfirm3() {
    if (!active) return;
    ui.modal({
      title: 'Clear Responses?',
      body: '<p>Are you completely sure? This will clear all responses (excluding marked answers) from this course. This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: () => {
            clearResponses();
          },
          close: true,
        },
      ],
    });
  }

  function clearResponses() {
    if (!active) return;
    const course = courses.find(c => document.querySelector(".course-period-input") ? (String(c.id) === document.querySelector(".course-period-input").value) : null);
    if (!course) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/responses', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        course_id: course.id
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Course responses cleared successfully.", 3000, "success", "bi bi-check-circle-fill");
        return window.location.href = '/admin/responses';
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  async function getSettings(key) {
    if (!active) return;
    return key ? settings[key] : settings;
  }

  async function settingsPush(key, value) {
    if (!active) return;
    await fetch(domain + '/settings', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        key: key,
        value: value
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(r => {
        return key ? (r[key] || null) : r;
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function updateExportReportCourses() {
    document.getElementById("export-report-course").innerHTML = '<option value="">All Courses</option>';
    courses.forEach(course => {
      var option = document.createElement('option');
      option.value = course.id;
      option.innerHTML = course.name;
      document.getElementById("export-report-course").appendChild(option);
    });
    document.getElementById("export-report-course").value = document.querySelector(".course-period-input").value;
  }

  async function exportReport() {
    if (!active) return;
    this.disabled = true;
    document.getElementById("export-report-course").disabled = true;
    document.getElementById("export-report-period").disabled = true;
    document.getElementById("export-report-start-date").disabled = true;
    document.getElementById("export-report-end-date").disabled = true;
    ui.toast("Generating report...", 3000, "info", "bi bi-download");
    var exportReportOptions = {};
    if (document.getElementById("export-report-course").value) exportReportOptions['course_id'] = document.getElementById("export-report-course").value;
    if (document.getElementById("export-report-period").value) exportReportOptions['period'] = document.getElementById("export-report-period").value;
    if (document.getElementById("export-report-start-date").value) exportReportOptions['start'] = document.getElementById("export-report-start-date").value;
    if (document.getElementById("export-report-end-date").value) exportReportOptions['end'] = document.getElementById("export-report-end-date").value;
    ui.setUnsavedChanges(true);
    await fetch(domain + '/report', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(exportReportOptions)
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(r => {
        if (!r || !r.filename) {
          ui.toast("Error generating report.", 3000, "error", "bi bi-exclamation-triangle-fill");
          this.disabled = false;
          document.getElementById("export-report-course").disabled = false;
          document.getElementById("export-report-period").disabled = false;
          document.getElementById("export-report-start-date").disabled = false;
          document.getElementById("export-report-end-date").disabled = false;
          ui.setUnsavedChanges(true);
          return;
        }
        ui.setUnsavedChanges(false);
        ui.toast("Report generated successfully.", 3000, "success", "bi bi-check-circle-fill");
        ui.toast(`Downloading ${r.filename.split('/')[r.filename.split('/').length - 1]}...`, 3000, "info", "bi bi-download");
        const link = document.createElement('a');
        link.href = r.filename;
        link.download = r.filename.split('/')[r.filename.split('/').length - 1];
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        this.disabled = false;
        document.getElementById("export-report-course").disabled = false;
        document.getElementById("export-report-period").disabled = false;
        document.getElementById("export-report-start-date").disabled = false;
        document.getElementById("export-report-end-date").disabled = false;
        ui.toast("Report downloaded successfully.", 3000, "success", "bi bi-check-circle-fill");
        ui.view();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function editUserModal() {
    if (!active) return;
    const user = this.parentElement.parentElement.dataset.recordId;
    const role = this.parentElement.parentElement.querySelector('.role').innerText;
    const partialAccessCourses = JSON.parse(this.parentElement.parentElement.querySelector('.partialAccessCourses').innerText);
    const fullAccessCourses = JSON.parse(this.parentElement.parentElement.querySelector('.fullAccessCourses').innerText);
    const anonymousResponses = this.parentElement.parentElement.querySelector('.anonymousResponses').innerHTML.includes('check');
    ui.modal({
      title: 'Edit User',
      body: `<p>Edit <code>${role}</code> user <code>${user}</code>. This action is not reversible.${(user === storage.get("usr")) ? '<br><br>Changing your own password will result in system logoff.' : ''}</p>`,
      inputs: [
        {
          label: 'Role',
          type: 'select',
          options: [
            {
              value: 'admin',
              text: 'Admin'
            },
            {
              value: 'ta',
              text: 'TA'
            }
          ],
          defaultValue: role,
          required: true,
        },
        {
          label: 'New Password',
          type: 'password',
        },
        {
          label: 'Partial Access Courses',
          type: 'select',
          options: courses.map(course => ({
            value: String(course.id),
            text: course.name,
            selected: partialAccessCourses ? partialAccessCourses.includes(course.id) : false,
          })),
          multiple: true,
        },
        {
          label: 'Full Access Courses',
          type: 'select',
          options: courses.map(course => ({
            value: String(course.id),
            text: course.name,
            selected: fullAccessCourses ? fullAccessCourses.includes(course.id) : false,
          })),
          multiple: true,
        },
        {
          label: 'Anonymized Responses',
          type: 'select',
          options: [
            {
              value: 0,
              text: 'Off',
              selected: !anonymousResponses,
            },
            {
              value: 1,
              text: 'On',
              selected: anonymousResponses,
            },
          ]
        },
        {
          label: 'Admin Password',
          type: 'password',
          required: true,
        }
      ],
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: (inputValues) => {
            editUser(inputValues, user);
          },
          close: true,
        },
      ],
    });
  }

  function editUser(inputValues, user) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/user', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        username: user,
        password: inputValues[1],
        role: inputValues[0],
        partialAccessCourses: inputValues[2] || [],
        fullAccessCourses: inputValues[3] || [],
        anonymousResponses: inputValues[4],
        admin_password: inputValues[5],
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully edited user.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function addUserModal() {
    if (!active) return;
    ui.modal({
      title: 'Add User',
      body: `<p>Grant a new user access to the administration-side.</p>`,
      inputs: [
        {
          label: 'Role',
          type: 'select',
          options: [
            {
              value: 'admin',
              text: 'Admin'
            },
            {
              value: 'ta',
              text: 'TA'
            }
          ],
          defaultValue: 'ta',
          required: true,
        },
        {
          label: 'Username / Seat Code',
          type: 'text',
          required: true,
        },
        {
          label: 'Password',
          type: 'password',
          required: true,
        },
        {
          label: 'Partial Access Courses',
          type: 'select',
          options: courses.map(course => ({
            value: String(course.id),
            text: course.name
          })),
          multiple: true,
        },
        {
          label: 'Full Access Courses',
          type: 'select',
          options: courses.map(course => ({
            value: String(course.id),
            text: course.name
          })),
          multiple: true,
        },
        {
          label: 'Anonymized Responses',
          type: 'select',
          options: [
            {
              value: 0,
              text: 'Off',
            },
            {
              value: 1,
              text: 'On',
            },
          ]
        },
        {
          label: 'Admin Password',
          type: 'password',
          required: true,
        }
      ],
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: (inputValues) => {
            addUser(inputValues);
          },
          close: true,
        },
      ],
    });
  }

  function addUser(inputValues) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/users', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        username: inputValues[1],
        password: inputValues[2],
        role: inputValues[0],
        partialAccessCourses: inputValues[3] || [],
        fullAccessCourses: inputValues[4] || [],
        anonymousResponses: inputValues[5],
        admin_password: inputValues[6],
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully added user.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function deleteUserModal() {
    if (!active) return;
    const user = this.parentElement.parentElement.dataset.recordId;
    const role = this.parentElement.parentElement.querySelector('.role').innerText;
    ui.modal({
      title: 'Delete User',
      body: `<p>Are you sure you would like to delete the <code>${role}</code> user <code>${user}</code>? This action is not reversible.${(user === storage.get("usr")) ? '<br><br>Deleting your own user will result in system logoff.' : ''}${(role === 'admin') ? '<br><br>Warning: You are deleting an admin user. Proceed with caution.' : ''}</p>`,
      inputs: [
        {
          label: 'Admin Password',
          type: 'password',
          required: true,
        }
      ],
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: (inputValues) => {
            deleteUser(inputValues, user);
          },
          close: true,
        },
      ],
    });
  }

  function deleteUser(inputValues, user) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/users', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        username: user,
        admin_password: inputValues,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully deleted user.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function updateLogs() {
    document.querySelector('.logs').innerHTML = '<div class="row header"><span hidden>Action</span><span>Details</span><span class="smedium">Timestamp</span></div>';
    var filteredLogs = logs.filter(l => l.user.startsWith(document.getElementById("filter-logs-by-username-input").value)).filter(l => document.getElementById("filter-logs-by-action-input").value ? l.action.endsWith(document.getElementById("filter-logs-by-action-input").value) : true).filter(l => document.querySelector('#filter-logs-by-type [aria-selected="true"]').getAttribute('data-value') ? l.action.toLowerCase().startsWith(document.querySelector('#filter-logs-by-type [aria-selected="true"]').getAttribute('data-value')) : true);
    if (filteredLogs.length > 0) {
      document.getElementById('no-logs').setAttribute('hidden', '');
      document.querySelector('.logs').removeAttribute('hidden');
    } else {
      document.getElementById('no-logs').removeAttribute('hidden');
      document.querySelector('.logs').setAttribute('hidden', '');
    }
    filteredLogs.forEach(log => {
      document.querySelector('.logs').innerHTML += `<div class="enhanced-item${log.undid ? ' disabled' : ''}" data-record-id="${log.id}">
        <span class="action" hidden>${log.action}</span>
        <span class="details">${escapeHTML(log.details)}</span>
        <span class="timestamp fit">${time.unixToString(log.timestamp)}</span>
        <span class="actions fit showonhover">
          <button class="icon" data-undo-action tooltip="Undo Action">
            <i class="bi bi-arrow-counterclockwise"></i>
          </button>
          <button class="icon" data-clear-log tooltip="Clear Entry">
            <i class="bi bi-trash"></i>
          </button>
        </span>
      </div>`;
    });
    document.querySelectorAll('[data-undo-action]').forEach(button => button.addEventListener('click', undoActionModal));
    document.querySelectorAll('[data-clear-log]').forEach(button => button.addEventListener('click', clearLogModal));
  }

  function clearLogsModal() {
    if (!active) return;
    ui.modal({
      title: 'Clear Logs',
      body: '<p>Are you sure you would like to clear all logs from the database? This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Clear',
          class: 'submit-button',
          onclick: () => {
            clearLogs();
          },
          close: true,
        },
      ],
    });
  }

  function clearLogs() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/logs', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully cleared logs.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function clearLogModal() {
    if (!active) return;
    const id = this.parentElement.parentElement.dataset.recordId;
    const details = this.parentElement.parentElement.querySelector('.details').innerText;
    const timestamp = this.parentElement.parentElement.querySelector('.timestamp').innerText;
    ui.modal({
      title: 'Clear Log',
      body: `<p>Are you sure you would like to clear this log from the database? This action is not reversible.<br><br>Details: ${details}<br>Timestamp: ${timestamp}</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Clear',
          class: 'submit-button',
          onclick: () => {
            clearLog(id);
          },
          close: true,
        },
      ],
    });
  }

  function clearLog(id) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/logs', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        id,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully cleared log.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function undoActionModal() {
    if (!active) return;
    const id = this.parentElement.parentElement.dataset.recordId;
    const details = this.parentElement.parentElement.querySelector('.details').innerText;
    const timestamp = this.parentElement.parentElement.querySelector('.timestamp').innerText;
    const action = this.parentElement.parentElement.querySelector('.action').innerText;
    ui.modal({
      title: 'Undo Action',
      body: `<p>Are you sure you would like to undo this action? This action is not reversible.<br><br>Action: ${action}<br>Details: ${details}<br>Timestamp: ${timestamp}</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Undo',
          class: 'submit-button',
          onclick: () => {
            undoAction(id);
          },
          close: true,
        },
      ],
    });
  }

  function undoAction(id) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/log', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        id,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully undid action.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function removePasswordsModal() {
    if (!active) return;
    ui.modal({
      title: 'Remove Passwords',
      body: '<p>Are you sure you would like to remove passwords from all seat codes? All seat codes will lose their saved settings. This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Remove',
          class: 'submit-button',
          onclick: () => {
            removePasswords();
          },
          close: true,
        },
      ],
    });
  }

  function removePasswords() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/passwords', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully removed passwords.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function removePasswordModal() {
    if (!active) return;
    const seatCode = this.parentElement.parentElement.dataset.recordId;
    ui.modal({
      title: 'Remove Password',
      body: `<p>Are you sure you would like to remove the password from seat code <code>${seatCode}</code>? This seat code will lose all their saved settings. This action is not reversible.</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Remove',
          class: 'submit-button',
          onclick: () => {
            removePassword(seatCode);
          },
          close: true,
        },
      ],
    });
  }

  function removePassword(seatCode) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/passwords', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        seatCode,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully removed password.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function resetPasswordModal() {
    if (!active) return;
    const seatCode = this.parentElement.parentElement.dataset.recordId;
    ui.modal({
      title: 'Reset Password',
      body: `<p>Are you sure you would like to reset this password's associated password? The seat code will be prompted to set a new password on next app load. This action is not reversible.</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Reset',
          class: 'submit-button',
          onclick: () => {
            resetPassword(seatCode);
          },
          close: true,
        },
      ],
    });
  }

  function resetPassword(seatCode) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/password', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        seatCode,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully reset password.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function createBackupModal() {
    if (!active) return;
    if ([...document.querySelectorAll('.backups .modified')].find(b => b.innerText === time.unixToString(new Date()))) return ui.toast("Wait 1 minute before requesting another backup.", 5000, "error", "bi bi-exclamation-triangle-fill");
    ui.modal({
      title: 'Create Backup',
      body: '<p>Create a downloadable ZIP file backup of server contents. The backup will include all site pages, scripts, stylesheets, other assets, frontend files, frontend beta files, API files, necessary scripts, uploaded files (question images and syllabus), recently exported reports and backups, databases, templates, and server management files. Files containing hashed user passwords will not be included in the backup. Contact your hosting provider to access these private files, or log in to your hosting panel.</p>',
      inputs: [
        {
          label: 'Include Previous Backups',
          type: 'select',
          options: [
            {
              value: 'true',
              text: 'Yes'
            },
            {
              value: 'false',
              text: 'No'
            }
          ],
          defaultValue: 'false',
        },
      ],
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Create',
          class: 'submit-button',
          onclick: (inputValue) => {
            createBackup(inputValue);
          },
          close: true,
        },
      ],
    });
  }

  function createBackup(inputValue) {
    if (!active) return;
    ui.toast("Generating backup...", 3000, "info", "bi bi-download");
    ui.setUnsavedChanges(true);
    fetch(domain + '/backup', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        include_previous_backups: inputValue || false,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(r => {
        ui.setUnsavedChanges(false);
        if (!r || !r.filename) {
          ui.toast("Error generating backup.", 3000, "error", "bi bi-exclamation-triangle-fill");
          return;
        }
        ui.toast("Backup generated successfully.", 3000, "success", "bi bi-check-circle-fill");
        ui.view();
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function downloadBackupModal() {
    if (!active) return;
    const filename = this.parentElement.parentElement.dataset.recordId;
    const file_name = this.parentElement.parentElement.querySelector('.file_name').innerText;
    const type = this.parentElement.parentElement.querySelector('.type').innerText;
    const modified = this.parentElement.parentElement.querySelector('.modified').innerText;
    const size = this.parentElement.parentElement.querySelector('.size').innerText;
    ui.modal({
      title: 'Download Backup',
      body: `<p>Downloading this <code>${type}</code> backup will take up ${size} of disk space on your hard drive.<br><br>Name: ${file_name}<br>Type: ${type}<br>Modified: ${modified}<br>Size: ${size}</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Download',
          class: 'submit-button',
          onclick: () => {
            this.disabled = true;
            ui.toast(`Downloading ${file_name}.${type.toLowerCase()}...`, 3000, "info", "bi bi-download");
            const link = document.createElement('a');
            link.href = filename;
            link.download = filename.split('/')[filename.split('/').length - 1];
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            this.disabled = false;
            ui.toast("Backup downloaded successfully.", 3000, "success", "bi bi-check-circle-fill");
          },
          close: true,
        },
      ],
    });
  }

  function deleteBackupsModal() {
    if (!active) return;
    ui.modal({
      title: 'Delete All Backups',
      body: '<p>Are you sure you would like to delete all backups? This action is not reversible.</p>',
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Delete',
          class: 'submit-button',
          onclick: () => {
            deleteBackups();
          },
          close: true,
        },
      ],
    });
  }

  function deleteBackups() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/backups', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully deleted all backups.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function deleteBackupModal() {
    if (!active) return;
    const file_name = this.parentElement.parentElement.querySelector('.file_name').innerText;
    const type = this.parentElement.parentElement.querySelector('.type').innerText;
    const modified = this.parentElement.parentElement.querySelector('.modified').innerText;
    const size = this.parentElement.parentElement.querySelector('.size').innerText;
    ui.modal({
      title: 'Delete Backup',
      body: `<p>Are you sure you would like to delete backup? This action is not reversible.<br><br>Name: ${file_name}<br>Type: ${type}<br>Modified: ${modified}<br>Size: ${size}</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Delete',
          class: 'submit-button',
          onclick: () => {
            deleteBackup(file_name, type);
          },
          close: true,
        },
      ],
    });
  }

  function deleteBackup(file_name, type) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/backup', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        file_name: `${file_name}.${type.toLowerCase()}`,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully deleted backup.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  function archiveType(mode) {
    const current = document.querySelector(`[data-archive-type="${archiveTypeSelected}"]`);
    const fromHeight = current?.getBoundingClientRect().height;
    if (archiveTypeSelected == mode) return;
    document.querySelectorAll("[data-archive-type]").forEach((item) => {
      if (item.getAttribute("data-archive-type") == mode) {
        item.style.removeProperty("display");
      } else {
        item.style.display = "none";
      }
    });
    const container = document.querySelector(".answer-container");
    const target = document.querySelector(`[data-archive-type="${mode}"]`);
    const toHeight = target.getBoundingClientRect().height;
    ui.animate(
      container,
      fromHeight
        ? {
          height: fromHeight + "px",
        }
        : undefined,
      {
        height: toHeight + "px",
      },
      500,
      false,
    );
    archiveTypeSelected = mode;
  }

  function archiveModal(itemType, itemId = null) {
    if (!active) return;
    var itemName = null;
    switch (itemType) {
      case 'course':
        if (!itemId) itemId = document.querySelector(".course-period-input") ? courses.find(c => (String(c.id) === document.querySelector(".course-period-input").value))?.id : null;
        itemName = document.querySelector(".course-period-input") ? courses.find(c => (String(c.id) === document.querySelector(".course-period-input").value))?.name : null;
        break;
      case 'segment':
        if (!itemId) itemId = loadedSegment ? loadedSegment.id : null;
        itemName = loadedSegment ? loadedSegment.name : null;
        break;
      case 'question':
        itemName = questions.find(q => String(q.id) === itemId)?.number;
        break;
      default:
        return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
    }
    if ((typeof itemId === 'object') || (typeof itemId === 'undefined')) return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
    ui.modal({
      title: 'Archive Item',
      body: `<p>Archiving this ${itemType} will hide it from student view and admin-side management, and will only be accessible from the Archive page. After archiving this ${itemType}, editing it will be disabled.</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Archive',
          class: 'submit-button',
          onclick: () => {
            archive(itemType, String(itemId), itemName);
          },
          close: true,
        },
      ],
    });
  }

  function archiveMultipleModal() {
    if (!active) return;
    var archivingList = [];
    var archivingListString = "";
    document.querySelectorAll('.selected').forEach(e => {
      if (!e.id) return;
      var itemType = (e.querySelector('data-swapy-item') ? e.querySelector('data-swapy-item').getAttribute('data-swapy-item') : e.id).split('-')[0];
      var itemId = (e.querySelector('data-swapy-item-id') ? e.querySelector('data-swapy-item-id').getAttribute('data-swapy-item-id') : e.id).split('-')[1];
      var itemName = null;
      switch (itemType) {
        case 'segment':
          itemName = segments.find(s => String(s.id) === itemId).name;
          break;
        case 'question':
          itemName = questions.find(q => String(q.id) === itemId).number;
          break;
        case 'response':
          itemName = responses.find(r => String(r.id) === itemId).id;
          break;
        default:
          return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
      }
      if ((typeof itemId === 'object') || (typeof itemId === 'undefined')) return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
      archivingList.push({
        type: itemType,
        id: itemId,
        name: itemName,
      });
      archivingListString += `<br>${itemType[0].toUpperCase()}${itemType.slice(1)}: ${itemName || itemId}`;
    });
    if (archivingList.length === 0) return ui.toast("No items selected.", 5000, "error", "bi bi-exclamation-triangle-fill");
    ui.modal({
      title: 'Archive Selected',
      body: `<p>Archiving these ${archivingList[0].type}s will hide them from student view and admin-side management, and will only be accessible from the Archive page. After archiving these ${archivingList[0].type}s, editing them will be disabled.<br>${archivingListString}</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Archive Selected',
          class: 'submit-button',
          onclick: async () => {
            for (var i = 0; i < archivingList.length; i++) {
              await archive(archivingList[i].type, String(archivingList[i].id), archivingList[i].name)
                .catch(error => {
                  if (storage.get("developer")) {
                    alert(`Error @ admin.js: ${error.message}`);
                  } else {
                    ui.reportBugModal(null, String(error.stack));
                  }
                });
            }
          },
          close: true,
        },
      ],
    });
  }

  async function archive(itemType, itemId, itemName = null) {
    if (!active || !itemType || !itemId) return;
    ui.toast(`Archiving ${itemType} ${itemName || itemId}...`, 3000, "info", "bi bi-archive");
    ui.setUnsavedChanges(true);
    await fetch(domain + '/archive', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        item_type: itemType,
        item_id: itemId,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast(`Successfully archived ${itemType} ${itemName || itemId}.`, 3000, "success", "bi bi-check-lg");
        if (loadedSegmentEditor) return window.location.href = '/admin/';
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function unarchiveModal() {
    if (!active) return;
    if (!this || !this.parentElement) return;
    var itemType = this.parentElement.getAttribute('archive-type');
    var itemId = this.parentElement.dataset.archiveId;
    if (!itemType || !itemId) return;
    var itemName = null;
    switch (itemType) {
      case 'course':
        itemName = courses.find(c => String(c.id) === itemId)?.name;
        break;
      case 'segment':
        itemName = segments.find(s => String(s.id) === itemId)?.name;
        break;
      case 'question':
        itemName = questions.find(q => String(q.id) === itemId)?.number;
        break;
      case 'response':
        itemName = itemId;
        break;
      default:
        return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
    }
    if ((typeof itemId === 'object') || (typeof itemId === 'undefined')) return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
    ui.modal({
      title: 'Unarchive Item',
      body: `<p>Unarchiving this ${itemType} will restore it to how it was before archiving, given that all dependents still have the ${itemType} linked.</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Unarchive',
          class: 'submit-button',
          onclick: () => {
            unarchive(itemType, String(itemId), itemName);
          },
          close: true,
        },
      ],
    });
  }

  function unarchiveMultipleModal() {
    if (!active) return;
    var unarchivingList = [];
    var unarchivingListString = "";
    document.querySelectorAll('.selected').forEach(e => {
      if (!e.getAttribute('archive-type') || !e.id) return;
      var itemType = e.getAttribute('archive-type');
      var itemId = e.id;
      var itemName = null;
      switch (itemType) {
        case 'course':
          itemName = courses.find(c => String(c.id) === itemId)?.name;
          break;
        case 'segment':
          itemName = segments.find(s => String(s.id) === itemId)?.name;
          break;
        case 'question':
          itemName = questions.find(q => String(q.id) === itemId)?.number;
          break;
        case 'response':
          itemName = itemId;
          break;
        default:
          return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
      }
      if ((typeof itemId === 'object') || (typeof itemId === 'undefined')) return ui.toast("Item to archive not found.", 5000, "error", "bi bi-exclamation-triangle-fill");
      unarchivingList.push({
        type: itemType,
        id: itemId,
        name: itemName,
      });
      unarchivingListString += `<br>${itemType[0].toUpperCase()}${itemType.slice(1)}: ${itemName || itemId}`;
    });
    if (unarchivingList.length === 0) return ui.toast("No items selected.", 5000, "error", "bi bi-exclamation-triangle-fill");
    ui.modal({
      title: 'Unarchive Selected',
      body: `<p>Unarchiving these items will restore them to how they were before archiving, given that all dependents still have the item linked.<br>${unarchivingListString}</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Unarchive Selected',
          class: 'submit-button',
          onclick: async () => {
            for (var i = 0; i < unarchivingList.length; i++) {
              await unarchive(unarchivingList[i].type, String(unarchivingList[i].id), unarchivingList[i].name)
                .catch(error => {
                  if (storage.get("developer")) {
                    alert(`Error @ admin.js: ${error.message}`);
                  } else {
                    ui.reportBugModal(null, String(error.stack));
                  }
                });
            }
          },
          close: true,
        },
      ],
    });
  }

  async function unarchive(itemType, itemId, itemName = null) {
    if (!active || !itemType || !itemId) return;
    ui.toast(`Unarchiving ${itemType} ${itemName || itemId}...`, 3000, "info", "bi bi-archive");
    ui.setUnsavedChanges(true);
    await fetch(domain + '/unarchive', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        item_type: itemType,
        item_id: itemId,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast(`Successfully unarchived ${itemType} ${itemName || itemId}.`, 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function viewRoster() {
    if (!this || !this.parentElement || !this.parentElement.querySelector('input').dataset.period) return;
    const roster = rosters.find(roster => String(roster.period) === this.parentElement.querySelector('input').dataset.period);
    var rosterDataString = '';
    JSON.parse(roster.data).forEach(row => {
      rosterDataString += `<br>${row.seatCode}: ${row.last}, ${row.first} (${row.email})`;
    });
    ui.modal({
      title: `Period ${roster.period} Roster`,
      body: `<p>${JSON.parse(roster.data).length} students<br>Last updated ${time.unixToString(roster.last_updated)}<br>${rosterDataString}</p>`,
      buttons: [
        {
          text: 'Download',
          class: 'submit-button',
          onclick: async () => {
            this.disabled = true;
            ui.toast(`Downloading ${roster.url.split('/')[roster.url.split('/').length - 1]}...`, 3000, "info", "bi bi-download");
            const link = document.createElement('a');
            link.href = roster.url;
            link.download = roster.url.split('/')[roster.url.split('/').length - 1];
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            this.disabled = false;
            ui.toast("Roster downloaded successfully.", 3000, "success", "bi bi-check-circle-fill");
          },
          close: true,
        },
        {
          text: 'Remove',
          class: 'submit-button',
          onclick: async () => {
            removeRosterConfirm(roster.period);
          },
          close: true,
        },
        {
          text: 'Replace',
          class: 'submit-button',
          onclick: async () => {
            renderRosterPond(roster.period);
          },
          close: true,
        },
      ],
    });
  }

  function uploadRoster() {
    if (!this || !this.parentElement || !this.parentElement.querySelector('input').dataset.period) return;
    renderRosterPond(this.parentElement.querySelector('input').dataset.period);
  }

  async function renderRosterPond(period) {
    if (!active) return;
    if (!period) return;
    const url = '/admin/upload?period=' + period;
    const width = 600;
    const height = 217;
    const left = (window.screen.width / 2) - (width / 2);
    const top = (window.screen.height / 2) - (height / 2);
    const windowFeatures = `width=${width},height=${height},resizable=no,scrollbars=no,status=yes,left=${left},top=${top}`;
    const newWindow = window.open(url, '_blank', windowFeatures);
    let uploadSuccessful = false;
    window.addEventListener('message', (event) => {
      if (event.origin !== (window.location.protocol + '//' + window.location.hostname + (window.location.port ? ':' + window.location.port : ''))) return;
      if (event.data === 'uploadSuccess') uploadSuccessful = true;
    }, false);
    const checkWindowClosed = setInterval(function () {
      if (newWindow && newWindow.closed) {
        clearInterval(checkWindowClosed);
        if (uploadSuccessful) {
          ui.modeless(`<i class="bi bi-cloud-upload"></i>`, "Uploaded");
        } else {
          ui.modeless(`<i class="bi bi-exclamation-triangle"></i>`, "Upload Cancelled");
        }
        init();
      }
    }, 1000);
  }

  function removeRosterConfirm(period) {
    if (!active) return;
    ui.view();
    ui.modal({
      title: `Remove roster for Period ${period}?`,
      body: `<p>This will remove all student seat code assignments from the system.</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: () => {
            removeRoster(period);
          },
          close: true,
        },
      ],
    });
  }

  function removeRoster(period) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/roster', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        period,
      }),
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast("Successfully removed roster.", 3000, "success", "bi bi-check-lg");
        init();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
        pollingOff();
      });
  }

  document.getElementById("download-roster-template-button")?.addEventListener("click", () => {
    const templateUrl = `${domain}/uploads/rosters/template.csv`;
    ui.toast(`Downloading ${templateUrl.split('/')[templateUrl.split('/').length - 1]}...`, 3000, "info", "bi bi-download");
    const link = document.createElement('a');
    link.href = templateUrl;
    link.download = templateUrl.split('/')[templateUrl.split('/').length - 1];
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    ui.toast("Roster template downloaded successfully.", 3000, "success", "bi bi-check-circle-fill");
  });

  function selectBetween() {
    if (!active) return;
    ui.setUnsavedChanges(true);
    if (document.querySelectorAll('.selected').length < 2) return ui.toast("At least 2 bounds required.", 5000, "error", "bi bi-exclamation-triangle-fill");
    const selected = document.querySelectorAll('.selected');
    const first = selected[0];
    const last = selected[selected.length - 1];
    const selectElements = [...first.parentElement.children].filter(child => child.querySelector('[data-select]'));
    let inBounds = false;
    selectElements.forEach((el) => {
      if (el === first || el === last) {
        inBounds = !inBounds;
      } else if (inBounds) {
        el.classList.add('selected');
      }
    });
  }

  function rotatePeriodConfirm() {
    if (!active) return;
    ui.view();
    const rotatePeriodN = Number(document.getElementById('rotate-period-input').value);
    ui.modal({
      title: `Rotate ${rotatePeriodN ? 'period' : 'all periods'}?`,
      body: `<p>This will archive all responses from this period, as well as remove all TA users and saved seat code settings and passwords for ${rotatePeriodN ? 'this period' : 'all periods'}. This action is not reversible.</p>`,
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: () => {
            rotatePeriodN ? rotatePeriod(rotatePeriodN) : rotatePeriodConfirm2();
          },
          close: true,
        },
      ],
    });
  }

  function rotatePeriodConfirm2() {
    if (!active) return;
    ui.view();
    ui.modal({
      title: "Rotate all periods?",
      body: "<p>Are you sure? This will archive all responses from this period, as well as remove all TA users and saved seat code settings and passwords for all periods. This action is not reversible.</p>",
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: () => {
            rotatePeriodConfirm3();
          },
          close: true,
        },
      ],
    });
  }

  function rotatePeriodConfirm3() {
    if (!active) return;
    ui.view();
    ui.modal({
      title: "Rotate all periods?",
      body: "<p>Are you completely sure? This will archive all responses from this period, as well as remove all TA users and saved seat code settings and passwords for all periods. This action is not reversible.</p>",
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Continue',
          class: 'submit-button',
          onclick: async () => {
            rotatePeriod();
            themes.resetTheme();
            await storage.idbReady;
            storage.idbDelete("cache").catch((e) => console.error('IDB delete failed', e));
            storage.delete("lastBulkLoad");
            storage.idbDelete("adminCache").catch((e) => console.error('IDB delete failed', e));
            storage.delete("lastAdminBulkLoad");
            location.reload();
          },
          close: true,
        },
      ],
    });
  }

  function rotatePeriod(period = 0) {
    if (!active) return;
    ui.setUnsavedChanges(true);
    fetch(domain + '/rotate', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        period: period
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(() => {
        ui.setUnsavedChanges(false);
        ui.toast(period ? `Period ${period} rotated successfully.` : "All periods rotated successfully.", 3000, "success", "bi bi-check-circle-fill");
        return window.location.reload();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  function updateExportResponsesCourses() {
    document.getElementById("export-responses-course").innerHTML = '<option value="">All Courses</option>';
    courses.forEach(course => {
      var option = document.createElement('option');
      option.value = course.id;
      option.innerHTML = course.name;
      document.getElementById("export-responses-course").appendChild(option);
    });
  }

  async function exportResponses() {
    if (!active) return;
    this.disabled = true;
    document.getElementById("export-responses-course").disabled = true;
    document.getElementById("export-responses-period").disabled = true;
    document.getElementById("export-responses-start-date").disabled = true;
    document.getElementById("export-responses-end-date").disabled = true;
    document.getElementById("export-responses-include-archived").disabled = true;
    ui.toast("Generating dump...", 3000, "info", "bi bi-download");
    var exportResponsesOptions = {};
    if (document.getElementById("export-responses-course").value) exportResponsesOptions['course_id'] = document.getElementById("export-responses-course").value;
    if (document.getElementById("export-responses-period").value) exportResponsesOptions['period'] = document.getElementById("export-responses-period").value;
    if (document.getElementById("export-responses-start-date").value) exportResponsesOptions['start'] = document.getElementById("export-responses-start-date").value;
    if (document.getElementById("export-responses-end-date").value) exportResponsesOptions['end'] = document.getElementById("export-responses-end-date").value;
    if (document.getElementById("export-responses-include-archived").value) exportResponsesOptions['include_archived'] = document.getElementById("export-responses-include-archived").value;
    ui.setUnsavedChanges(true);
    await fetch(domain + '/dump', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("usr"),
        pwd: storage.get("pwd"),
        ...exportResponsesOptions
      })
    })
      .then(async (r) => {
        if (!r.ok) {
          try {
            var re = await r.json();
            if (re.error || re.message) {
              ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
              throw new Error(re.error || re.message);
            } else {
              throw new Error("API error");
            }
          } catch (e) {
            throw new Error(e.message || "API error");
          }
        }
        return await r.json();
      })
      .then(r => {
        if (!r || !r.filename) {
          ui.toast("Error generating dump.", 3000, "error", "bi bi-exclamation-triangle-fill");
          this.disabled = false;
          document.getElementById("export-responses-course").disabled = false;
          document.getElementById("export-responses-period").disabled = false;
          document.getElementById("export-responses-start-date").disabled = false;
          document.getElementById("export-responses-end-date").disabled = false;
          document.getElementById("export-responses-include-archived").disabled = false;
          ui.setUnsavedChanges(true);
          return;
        }
        ui.setUnsavedChanges(false);
        ui.toast("Dump generated successfully.", 3000, "success", "bi bi-check-circle-fill");
        ui.toast(`Downloading ${r.filename.split('/')[r.filename.split('/').length - 1]}...`, 3000, "info", "bi bi-download");
        const link = document.createElement('a');
        link.href = r.filename;
        link.download = r.filename.split('/')[r.filename.split('/').length - 1];
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        this.disabled = false;
        document.getElementById("export-responses-course").disabled = false;
        document.getElementById("export-responses-period").disabled = false;
        document.getElementById("export-responses-start-date").disabled = false;
        document.getElementById("export-responses-end-date").disabled = false;
        document.getElementById("export-responses-include-archived").disabled = false;
        ui.toast("Dump downloaded successfully.", 3000, "success", "bi bi-check-circle-fill");
        ui.view();
      })
      .catch((e) => {
        console.error(e);
        if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
        if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
      });
  }

  async function autofillAnswers() {
    if (!active) return;
    const questionId = this.parentElement.parentElement.querySelector('.question-id-input')?.value;
    const questionTitle = this.parentElement.parentElement.querySelector('.question-text-input')?.value;
    const questionDescription = renderedEditors[Number(questionId)].getText().replaceAll('\\n', ' ').replaceAll('  ', ' ').trim() || null;
    const questionImages = [...new Set(JSON.parse(questions.find(q => String(q.id) === questionId).images))];
    // console.log(questionTitle, questionDescription, questionImages);
    ui.setUnsavedChanges(true);
    if (questionImages.length || questionDescription) {
      ui.startLoader();
      await fetch(domain + '/ai/q', {
        method: 'POST',
        body: JSON.stringify({
          usr: storage.get("usr"),
          pwd: storage.get("pwd"),
          OpenAI_API_Key: "sk-proj-18b3a02f4fb35e8a8421948667fbacf7_2ac9b775227456bb9d53d370cc299da7937deb6b_184751e482b7_f157c538a800",
          title: questionTitle,
          description: questionDescription,
          images: questionImages,
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      })
        .then(res => res.json())
        .then(data => {
          ui.stopLoader();
          const output = data.o;
          if (data.error || !data.o) {
            this.classList.add('error');
            setTimeout(() => {
              this.classList.remove('error');
            }, 2000);
            ui.toast(data.error, 5000, "error", "bi bi-exclamation-triangle-fill");
          } else {
            const aiCorrectAnswers = output.correct || [];
            const aiIncorrectAnswers = output.incorrect || [];
            [...this.parentElement.parentElement.querySelectorAll('.correctAnswers .button-grid')].filter(e => e.querySelector('.question-correct-answer-input').value === '').forEach(e => e.remove());
            [...this.parentElement.parentElement.querySelectorAll('.incorrectAnswers .button-grid')].filter(e => (e.querySelector('.question-incorrect-answer-input').value === '') && (e.querySelector('.question-incorrect-answer-reason-input').value === '')).forEach(e => e.remove());
            aiCorrectAnswers.forEach(answer => {
              if (!answer || [...this.parentElement.parentElement.querySelectorAll('.correctAnswers .button-grid')].find(e => e.querySelector('.question-correct-answer-input').value.toLowerCase() === answer.toLowerCase())) return;
              var input = document.createElement('div');
              input.className = "button-grid inputs";
              input.innerHTML = `<input type="text" autocomplete="off" class="question-correct-answer-input" value="${escapeHTML(answer)}" placeholder="Answer" /><button data-remove-correct-answer-input square><i class="bi bi-dash"></i></button><button data-convert-correct-answer-to-incorrect-answer square><i class="bi bi-arrow-down-up"></i></button>`;
              this.parentElement.parentElement.querySelector('.correctAnswers').insertBefore(input, this.parentElement.parentElement.querySelector('.correctAnswers').children[this.parentElement.parentElement.querySelector('.correctAnswers').children.length - 1]);
            });
            aiIncorrectAnswers.forEach(answer => {
              if (!answer.answer || !answer.reason || [...this.parentElement.parentElement.querySelectorAll('.incorrectAnswers .button-grid')].find(e => e.querySelector('.question-incorrect-answer-input').value.toLowerCase() === answer.answer.toLowerCase())) return;
              var input = document.createElement('div');
              input.className = "button-grid inputs";
              input.innerHTML = `<input type="text" autocomplete="off" class="question-incorrect-answer-input" value="${escapeHTML(answer.answer)}" placeholder="Answer" /><input type="text" autocomplete="off" class="question-incorrect-answer-reason-input" value="${escapeHTML(answer.reason)}" placeholder="Reason" /><button data-remove-incorrect-answer-input square><i class="bi bi-dash"></i></button><button data-convert-incorrect-answer-to-correct-answer square><i class="bi bi-arrow-down-up"></i></button>`;
              this.parentElement.parentElement.querySelector('.incorrectAnswers').insertBefore(input, this.parentElement.parentElement.querySelector('.incorrectAnswers').children[this.parentElement.parentElement.querySelector('.incorrectAnswers').children.length - 1]);
            });
            if (aiCorrectAnswers.length || aiIncorrectAnswers.length) this.parentElement.parentElement.setAttribute('modified', 'true');
            document.querySelectorAll('[data-add-correct-answer-input]').forEach(a => a.addEventListener('click', addCorrectAnswer));
            document.querySelectorAll('[data-remove-correct-answer-input]').forEach(a => a.addEventListener('click', removeCorrectAnswer));
            document.querySelectorAll('[data-add-incorrect-answer-input]').forEach(a => a.addEventListener('click', addIncorrectAnswer));
            document.querySelectorAll('[data-remove-incorrect-answer-input]').forEach(a => a.addEventListener('click', removeIncorrectAnswer));
            document.querySelectorAll('[data-convert-correct-answer-to-incorrect-answer]').forEach(a => a.addEventListener('click', convertToIncorrectAnswer));
            document.querySelectorAll('[data-convert-incorrect-answer-to-correct-answer]').forEach(a => a.addEventListener('click', convertToCorrectAnswer));
            this.classList.add('success');
            setTimeout(() => {
              this.classList.remove('success');
            }, 2000);
            ui.toast("Successfully autofilled answers.", 5000, "success", "bi bi-openai");
          }
        })
        .catch(error => {
          this.classList.add('error');
          setTimeout(() => {
            this.classList.remove('error');
          }, 2000);
          ui.toast(error, 5000, "error", "bi bi-exclamation-triangle-fill");
        });
    } else {
      ui.toast("Image(s) or description required.", 5000, "error", "bi bi-exclamation-triangle-fill");
      this.classList.add('error');
      setTimeout(() => {
        this.classList.remove('error');
      }, 2000);
      return;
    }
    ui.reloadUnsavedInputs();
  }

  function updateAISettings() {
    if (!aiInfo.has_api_key) {
      document.querySelectorAll('.ai-manager label').forEach(label => label.remove());
      document.querySelectorAll('.ai-manager textarea').forEach(textarea => textarea.remove());
      document.querySelectorAll('.ai-manager button').forEach(button => button.remove());
      document.querySelector('.ai-manager .ai-activation').outerHTML = `<div class="ai-activation error">
        <h4>AI is not activated.</h4>
        <p>Log in to the web hosting portal to enter your API key to enable AI use. Enter the API key as app environment secret <code>OPENAI_API_KEY</code>.</p>
        <a href="https://da.dangoweb.com:2222/"><button>Control Panel</button></a>
      </div>`;
      return;
    }
    if (!aiInfo.generator_enabled && !aiInfo.checker_enabled) {
      document.querySelector('.ai-manager .ai-activation').outerHTML = `<div class="ai-activation error">
        <h4>AI is not activated.</h4>
        <p>Enable full AI coverage for answer generation and automatic response marking.</p>
      </div>`;
    } else if (!aiInfo.generator_enabled || !aiInfo.checker_enabled) {
      document.querySelector('.ai-manager .ai-activation').outerHTML = `<div class="ai-activation warning">
        <h4>AI is only partially activated.</h4>
        <p>Enable full AI coverage for answer generation and automatic response marking.</p>
      </div>`;
    } else {
      document.querySelector('.ai-manager .ai-activation').outerHTML = `<div class="ai-activation success">
        <h4>AI is activated!</h4>
        <p>AI is activated and being used to generate answers and mark responses.</p>
        <div class="info">
          <p>API Key: ${aiInfo.has_api_key ? 'Exists' : 'Not found'}</p>
          <p>Model: ${aiInfo.model}</p>
        </div>
      </div>`;
    }
    document.getElementById('generate-answers').checked = aiInfo.generator_enabled;
    document.getElementById('check-responses').checked = aiInfo.checker_enabled;
    document.getElementById('generate-answers-prompt').placeholder = aiInfo.generate_answers_prompt;
    document.getElementById('generate-answers-prompt').value = aiInfo.generate_answers_prompt;
    document.getElementById('generate-answers-prompt-ending').placeholder = aiInfo.generate_answers_prompt_ending;
    document.getElementById('generate-answers-prompt-ending').value = aiInfo.generate_answers_prompt_ending;
    document.getElementById('check-responses-prompt').placeholder = aiInfo.check_responses_prompt;
    document.getElementById('check-responses-prompt').value = aiInfo.check_responses_prompt;
    document.getElementById('check-responses-prompt-ending').placeholder = aiInfo.check_responses_prompt_ending;
    document.getElementById('check-responses-prompt-ending').value = aiInfo.check_responses_prompt_ending;
    document.getElementById('maintenance-mode').checked = Number(settings['maintenance-mode'] || 0);
  }

  async function clearAnnouncement(platform) {
    if (!active) return;
    if (!platform) return;
    ui.setUnsavedChanges(true);
    document.querySelectorAll(`#${platform}-announcement :is(input, select, textarea)`).forEach(input => input.value = "");
    if (document.querySelector(`#${platform}-announcement [data-${platform}-announcement-image-remove]:not([hidden])`)) {
      document.querySelector(`#${platform}-announcement [data-${platform}-announcement-image-remove]:not([hidden])`).click();
    } else {
      await save(null)
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ admin.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      ui.setUnsavedChanges(false);
    }
  }

  function previousPage(paginationSection) {
    const group = Array.from(paginationSection.parentElement.parentElement.classList).find(a => Object.keys(pagination).includes(a));
    if (!group) return;
    if (document.querySelector('.questions') && ui.unsavedChanges) return ui.modal({
      title: 'Save Changes?',
      body: '<p>You must save or discard your changes before navigating to another page of questions.</p>',
      buttons: [
        {
          text: 'Discard',
          class: 'cancel-button',
          onclick: async () => {
            ui.setUnsavedChanges(false);
            previousPage(paginationSection);
          },
          close: true,
        },
        {
          text: 'Save',
          class: 'submit-button',
          onclick: async () => {
            await save(null, false)
              .catch(error => {
                if (storage.get("developer")) {
                  alert(`Error @ admin.js: ${error.message}`);
                } else {
                  ui.reportBugModal(null, String(error.stack));
                }
              });
            previousPage(paginationSection);
          },
          close: true,
        },
      ],
    });
    pagination[group].page = pagination[group].page - 1;
    if (document.querySelector('.responses')) {
      updateResponses();
    } else if (document.querySelector('.questions')) {
      updateQuestions();
    }
    syncPagination();
  }

  function nextPage(paginationSection) {
    const group = Array.from(paginationSection.parentElement.parentElement.classList).find(a => Object.keys(pagination).includes(a));
    if (!group) return;
    if (document.querySelector('.questions') && ui.unsavedChanges) return ui.modal({
      title: 'Save Changes?',
      body: '<p>You must save or discard your changes before navigating to another page of questions.</p>',
      buttons: [
        {
          text: 'Discard',
          class: 'cancel-button',
          onclick: async () => {
            ui.setUnsavedChanges(false);
            nextPage(paginationSection);
          },
          close: true,
        },
        {
          text: 'Save',
          class: 'submit-button',
          onclick: async () => {
            await save(null, false)
              .catch(error => {
                if (storage.get("developer")) {
                  alert(`Error @ admin.js: ${error.message}`);
                } else {
                  ui.reportBugModal(null, String(error.stack));
                }
              });
            nextPage(paginationSection);
          },
          close: true,
        },
      ],
    });
    pagination[group].page = pagination[group].page + 1;
    if (document.querySelector('.responses')) {
      updateResponses();
    } else if (document.querySelector('.questions')) {
      updateQuestions();
    }
    syncPagination();
  }

  function syncPagination() {
    Object.keys(pagination).forEach(group => {
      if (document.querySelector(`.${group} .pagination`)) {
        document.querySelectorAll(`.${group} .pagination`).forEach(paginationSection => {
          const currentPage = paginationSection.parentElement.querySelector('.current-page');
          const input = currentPage?.querySelector('.current-page-input');
          const totalSpan = currentPage?.querySelector('.current-page-total');
          const totalPages = Math.max(1, Math.ceil((pagination[group].total || 0) / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination[group].perPage)));
          if (input) input.value = Math.min(Math.max(1, pagination[group].page + 1), totalPages);
          if (totalSpan) totalSpan.innerText = totalPages;
          if (input && !input._pageHandlerAttached) {
            input.addEventListener('change', (e) => {
              let v = parseInt(e.target.value) || 1;
              if (v < 1) v = 1;
              if (v > totalPages) v = totalPages;
              e.target.value = v;
              goToPage(paginationSection, v - 1);
            });
            input._pageHandlerAttached = true;
          }
          paginationSection.parentElement.querySelector('.next-page-button').disabled = (pagination[group].page + 1 >= Math.ceil(pagination[group].total / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination[group].perPage))) ? true : false;
          paginationSection.parentElement.querySelector('.previous-page-button').disabled = (pagination[group].page - 1 < 0) ? true : false;
          paginationSection.parentElement.querySelector('.first-page-button').disabled = (pagination[group].page - 1 < 0) ? true : false;
          paginationSection.parentElement.querySelector('.last-page-button').disabled = (pagination[group].page + 1 >= Math.ceil(pagination[group].total / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination[group].perPage))) ? true : false;
        });
      }
    });
  }

  function pageQuestionIsOn(paginationSection, questionId) {
    const group = Array.from(paginationSection.parentElement.parentElement.classList).find(a => Object.keys(pagination).includes(a));
    if (!group) return 0;
    const questionIndex = questions.filter(q => document.querySelector(".filter-segment-input")?.value ? segments.filter(segment => JSON.parse(segment.question_ids).find(q1 => String(q1.id) === String(q.id))).map(segment => String(segment.id)).includes(String(document.querySelector(".filter-segment-input")?.value)) : true).findIndex(q => String(q.id) === String(questionId));
    if (questionIndex === -1) return 0;
    return Math.floor(questionIndex / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination[group].perPage)) || 0;
  }

  async function goToPage(paginationSection, page) {
    function findGroup(el) {
      let cur = el;
      for (let i = 0; i < 6 && cur; i++) {
        if (cur.classList) {
          const found = Array.from(cur.classList).find(a => Object.keys(pagination).includes(a));
          if (found) return found;
        }
        cur = cur.parentElement;
      }
      return null;
    }
    const group = findGroup(paginationSection);
    if (!group) return;
    pagination[group].page = page;
    if (document.querySelector('.responses')) {
      updateResponses();
    } else if (document.querySelector('.questions')) {
      updateQuestions();
    }
    syncPagination();
  }

  function firstPage(paginationSection) {
    goToPage(paginationSection, 0);
  }

  function lastPage(paginationSection) {
    const group = Array.from(paginationSection.parentElement.parentElement.classList).find(a => Object.keys(pagination).includes(a));
    if (!group) return;
    goToPage(paginationSection, Math.ceil(pagination[group].total / (storage.get("rowsPerPage") ? Number(storage.get("rowsPerPage")) : pagination[group].perPage)) - 1);
  }

  function toggleActionRefreshes() {
    if (!active) return;
    if (actionRefreshes) {
      actionRefreshes = false;
      document.querySelector('[data-action-refreshes] .bi-play-circle').style.display = "block";
      document.querySelector('[data-action-refreshes] .bi-pause-circle').style.display = "none";
      document.querySelector('[data-refresh-responses]')?.removeAttribute('hidden');
    } else {
      actionRefreshes = true;
      document.querySelector('[data-action-refreshes] .bi-play-circle').style.display = "none";
      document.querySelector('[data-action-refreshes] .bi-pause-circle').style.display = "block";
      document.querySelector('[data-refresh-responses]')?.setAttribute('hidden', '');
    }
  }

  function manageClassRecordings() {
    if (!active) return;
    // "site": "https://valleystream.sharepoint.com/sites/tvc6",
    // "library": "Documents", // Shared Documents -> Documents
    // "file": "TVC6 Test-20260808", // TVC6 Test-20260808_164630UTC-Meeting Recording -> TVC6 Test
    ui.modal({
      title: 'Manage Class Recordings',
      body: '<p>Link this course to Microsoft Teams and SharePoint automatic meeting recordings.</p>',
      inputs: [{
        type: 'select',
        label: 'Course',
        options: courses.map(course => ({
          value: String(course.id),
          text: (course.makeups_payload && (course.makeups_payload !== '{}')) ? `${course.name} (exists)` : course.name,
        })),
        multiple: false,
      }, {
        type: 'select',
        label: 'Action',
        options: [{
          value: 'new',
          text: 'New / Replace',
        }, {
          value: 'clear',
          text: 'Clear',
        }],
        multiple: false,
      }],
      buttons: [
        {
          text: 'Cancel',
          class: 'cancel-button',
          close: true,
        },
        {
          text: 'Next',
          class: 'submit-button',
          onclick: async (inputValues) => {
            const course = courses.find(course => String(course.id) === String(inputValues[0]));
            const action = inputValues[1];
            if (!String(course) || !action) {
              ui.toast("Invalid course or action.", 5000, "error", "bi bi-exclamation-triangle-fill");
              manageClassRecordings();
              return;
            }
            if (action === 'new') {
              ui.modal({
                title: 'Manage Class Recordings',
                body: '<p>Link this course to Microsoft Teams and SharePoint automatic meeting recordings.</p>',
                input: {
                  type: 'textarea',
                  label: 'Any Previous Recording URL (From Browser Search Bar)',
                  placeholder: 'https://organization.sharepoint.com/type/Team/_layouts/15/stream.aspx...',
                  pattern: /https:\/\/(.*)\.sharepoint\.com\/(.*)\/(.*)\/_layouts\/15\/stream\.aspx\?id=%2F(.*)%2F(.*)%2F(.*)%2D(.*)%2D(.*)%2Emp4(.*)/,
                },
                buttons: [
                  {
                    text: 'Cancel',
                    class: 'cancel-button',
                    close: true,
                  },
                  {
                    text: 'Validate',
                    class: 'submit-button',
                    onclick: async (inputValue) => {
                      if (!inputValue) {
                        ui.toast("Invalid recording URL.", 5000, "error", "bi bi-exclamation-triangle-fill");
                        manageClassRecordings();
                        return;
                      }
                      const pattern = /https:\/\/(.*)\.sharepoint\.com\/(.*)\/(.*)\/_layouts\/15\/stream\.aspx\?id=%2F(.*)%2F(.*)%2F(.*)%2D(.*)%2D(.*)%2Emp4(.*)/;
                      const validation = pattern.test(inputValue);
                      if (!validation) {
                        ui.toast("Invalid recording URL.", 5000, "error", "bi bi-exclamation-triangle-fill");
                        manageClassRecordings();
                        return;
                      }
                      const match = [...pattern.exec(inputValue)].map(chunk => decodeURIComponent(chunk));
                      if (!(match && (match[4].split('/')[0] === match[2]) && (match[4].split('/')[1] === match[3]) && match[4].split('/')[2] && match[4].split('/')[2].split('/')[0] && match[5] && match[6] && (match[5] === 'Recordings') && (match[8] === 'Meeting Recording'))) {
                        ui.toast("Invalid recording URL.", 5000, "error", "bi bi-exclamation-triangle-fill");
                        manageClassRecordings();
                        return;
                      }
                      ui.modal({
                        title: 'Manage Class Recordings',
                        body: `<p>Does this look correct?</p><br>
                        <p>Course: ${course.name}<br>
                        Organization: ${match[1]}<br>
                        Type: ${match[2]}<br>
                        Team: ${match[3]}<br>
                        Library: ${match[4].split('/')[2].split('/')[0].replace('Shared ', '')}<br>
                        Meeting: ${match[6]}</p><br>`,
                        buttons: [
                          {
                            text: 'No',
                            class: 'cancel-button',
                            onclick: manageClassRecordings,
                            close: true,
                          },
                          {
                            text: 'Yes',
                            class: 'submit-button',
                            onclick: async () => {
                              await fetch(domain + '/course/recordings', {
                                method: "POST",
                                headers: {
                                  "Content-Type": "application/json",
                                },
                                body: JSON.stringify({
                                  usr: storage.get("usr"),
                                  pwd: storage.get("pwd"),
                                  course: course.id,
                                  makeups_payload: JSON.stringify({
                                    site: `https://${match[1]}.sharepoint.com/${match[2]}/${match[3]}`,
                                    library: match[4].split('/')[2].split('/')[0].replace('Shared ', ''),
                                    file: match[6],
                                  }),
                                }),
                              })
                                .then(async (r) => {
                                  if (!r.ok) {
                                    try {
                                      var re = await r.json();
                                      if (re.error || re.message) {
                                        ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
                                        throw new Error(re.error || re.message);
                                      } else {
                                        throw new Error("API error");
                                      }
                                    } catch (e) {
                                      throw new Error(e.message || "API error");
                                    }
                                  }
                                  return await r.json();
                                })
                                .then(() => {
                                  ui.setUnsavedChanges(false);
                                  ui.toast('Successfully saved connection.', 3000, "success", "bi bi-check-lg");
                                  init();
                                })
                                .catch((e) => {
                                  console.error(e);
                                  if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
                                  if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
                                });
                            },
                            close: true,
                          },
                        ],
                      });
                    },
                    close: true,
                  },
                ],
              });
            } else if (action === 'clear') {
              await fetch(domain + '/course/recordings/remove', {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  usr: storage.get("usr"),
                  pwd: storage.get("pwd"),
                  course: course.id,
                }),
              })
                .then(async (r) => {
                  if (!r.ok) {
                    try {
                      var re = await r.json();
                      if (re.error || re.message) {
                        ui.toast(re.error || re.message, 5000, "error", "bi bi-exclamation-triangle-fill");
                        throw new Error(re.error || re.message);
                      } else {
                        throw new Error("API error");
                      }
                    } catch (e) {
                      throw new Error(e.message || "API error");
                    }
                  }
                  return await r.json();
                })
                .then(() => {
                  ui.setUnsavedChanges(false);
                  ui.toast('Successfully removed connection.', 3000, "success", "bi bi-check-lg");
                  init();
                })
                .catch((e) => {
                  console.error(e);
                  if (!e.message || (e.message && (e.message.includes('NetworkError') || !e.message.includes(".")))) ui.view("api-fail");
                  if ((e.error === "Access denied.") || (e.message === "Access denied.")) return auth.admin(init);
                });
            }
          },
          close: true,
        },
      ],
    });
  }

  function downloadPowerAutomateFlow() {
    if (!active) return;
    const templateUrl = `${domain}/flow.zip`;
    ui.toast(`Downloading flow.zip...`, 3000, "info", "bi bi-download");
    const link = document.createElement('a');
    link.href = templateUrl;
    link.download = templateUrl.split('/')[templateUrl.split('/').length - 1];
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    ui.toast("Power Automate Flow downloaded successfully.", 3000, "success", "bi bi-check-circle-fill");
    window.open('https://make.powerautomate.com/');
  }
} catch (error) {
  if (storage.get("developer")) {
    alert(`Error @ admin.js: ${error.message}`);
  } else {
    ui.reportBugModal(null, String(error.stack));
  }
  throw error;
}
