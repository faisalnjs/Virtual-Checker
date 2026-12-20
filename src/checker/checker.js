/* eslint-disable no-extra-semi */
/* eslint-disable no-inner-declarations */
import * as ui from "/src/modules/ui.js";
import storage from "/src/modules/storage.js";
import * as auth from "/src/modules/auth.js";
import { isAddingAccount, submitAddedAccount } from "/src/modules/account-switcher.js";
import Element from "/src/modules/element.js";
import extendedSchedule from "/src/periods/extendedSchedule.json";
import * as themes from "/src/themes/themes.js";
import { maybeShowWrapped } from "/src/modules/virtual-wrapped.js";
import * as pets from "/src/modules/pets.js";

import { autocomplete, uniqueSymbols } from "/src/symbols/symbols.js";
import { unixToString, unixToTimeString } from "/src/modules/time.js";
import { getExtendedPeriodRange } from "/src/periods/periods";
import { convertLatexToAsciiMath, convertLatexToMarkup, renderMathInElement } from "mathlive";
import mediumZoom from "medium-zoom";
import confetti from "canvas-confetti";
import Quill from "quill";
import "faz-quill-emoji/autoregister";
``;

try {
  const domain = ((window.location.hostname.search('check') != -1) || (window.location.hostname.search('127') != -1)) ? `https://${(window.location.hostname.search('beta') != -1) ? 'beta.' : ''}api.check.vssfalcons.com` : `http://${document.domain}:5000`;
  const segments = document.getElementById("segment-input");
  const segmentInput = document.getElementById("segment-input");
  const questions = document.getElementById("question-input");
  const questionInput = document.getElementById("question-input");
  const answerInput = document.getElementById("answer-input");
  const mf = document.getElementById("math-input");
  const setInput = document.getElementById("set-input");
  var setInputs = document.querySelectorAll("[data-set-input]");
  const questionImages = document.querySelector('.images');
  const nextQuestionButtons = document.querySelectorAll('[data-next-question]');
  const prevQuestionButtons = document.querySelectorAll('[data-prev-question]');
  var period = document.querySelector(".period-input")?.value;

  var courses = [];
  var segmentsArray = [];
  var courseSegmentsArray = [];
  var questionsArray = [];
  let currentAnswerMode;
  let currentSetType = "brackets";
  let multipleChoice = null;
  let highestDataElement = null;
  let restoredSetType = "";
  var history = [];

  let historyIndex = 0;
  let feedbackRefresh = null;

  async function refreshFeedback(openHistory = false) {
    const seat = storage.get('code');
    const password = storage.get('password');
    if (!seat || !password) return;
    if (feedbackRefresh) {
      await feedbackRefresh.catch(() => { });
      if (openHistory) document.querySelector('[data-modal-view="history"]')?.click();
      return;
    }
    feedbackRefresh = (async () => {
      const [settings] = await Promise.all([
        auth.suggestionRequest('/password'),
        auth.bulkLoad(['courses', 'segments', 'questions', 'responses'], seat, password),
      ]);
      if ((storage.get('code') !== seat) || (storage.get('password') !== password)) return;
      await storage.idbReady;
      history = ((await storage.idbGet('cache')) || storage.get('cache') || {}).responses || [];
      if (openHistory) historyIndex = 0;
      await updateHistory();
      await ui.setNotifications(settings.notifications || []);
      if (openHistory) document.querySelector('[data-modal-view="history"]')?.click();
    })();
    try {
      await feedbackRefresh;
    } catch (error) {
      ui.toast(error.message || 'Could not refresh response feedback.', 5000, 'error');
    } finally {
      feedbackRefresh = null;
    }
  }

  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.seatCode && (String(event.data.seatCode) !== String(storage.get('code')))) return;
    if (event.data?.type === 'feedback-updated') refreshFeedback();
    if (event.data?.type === 'open-feedback') refreshFeedback(true);
  });
  function openDueSegment() {
    const match = /^#segment-(\d+)$/.exec(location.hash);
    if (!match || ![...segmentInput.options].some(option => option.value === match[1])) return;
    segmentInput.value = match[1];
    segmentInput.dispatchEvent(new Event('change'));
  }

  window.addEventListener('hashchange', () => {
    if (location.hash === '#history') {
      refreshFeedback(true);
    } else {
      openDueSegment();
    }
  });

  // Initialization
  async function init() {
    ui.startLoader();
    if (!document.querySelector(".course-input")) {
      ui.stopLoader();
      return;
    }
    // Populate seat code finder grid
    document.querySelector(".seat-grid").innerHTML = "";
    for (let col = 1; col <= 5; col++) {
      for (let row = 6; row > 0; row--) {
        period = document.querySelector(".period-input").value;
        const code = period + row.toString() + col.toString();
        const button = new Element("button", "", {
          click: () => {
            document.querySelector(".code-input").value = code;
            ui.view("settings/code");
          },
        }).element;
        document.querySelector(".seat-grid").append(button);
        ui.addTooltip(button, code);
      }
    }
    document.querySelector(".period-input").addEventListener("change", () => {
      document.querySelector(".seat-grid").innerHTML = "";
      for (let col = 1; col <= 5; col++) {
        for (let row = 6; row > 0; row--) {
          period = document.querySelector(".period-input").value;
          const code = period + row.toString() + col.toString();
          const button = new Element("button", "", {
            click: () => {
              document.querySelector(".code-input").value = code;
              ui.view("settings/code");
            },
          }).element;
          document.querySelector(".seat-grid").append(button);
          ui.addTooltip(button, code);
        }
      }
    });
    if (document.querySelector('[data-logout]')) document.querySelector('[data-logout]').addEventListener('click', () => auth.logout(init));
    if (document.querySelector('[data-toggle-layout]')) document.querySelector('[data-toggle-layout]').addEventListener('click', toggleLayout);
    if (document.querySelector('[data-toggle-segment-completion]')) document.querySelector('[data-toggle-segment-completion]').addEventListener('click', toggleSegmentCompletion);
    document.querySelector(".code-input").value = '';
    document.querySelectorAll("span.code").forEach((element) => {
      element.innerHTML = '';
    });
    document.title = 'Virtual Checker';
    // Get URL parameters
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    // Test for valid seat code
    const regex = /^[1-9][0-9][0-9]$/;
    if (regex.test(code)) {
      // Update seat code
      storage.set("code", code);
    }
    // Show seat code modal if no saved code exists
    if (!storage.get("code")) {
      ui.view("settings/code");
      return;
    }
    await auth.sync(false, updateCode)
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  };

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

  // Process check
  function processCheck() {
    if (!storage.get("password")) {
      auth.sync(false);
      return;
    }
    document.getElementById("submit-button").disabled = true;
    const mode = ui.getButtonSelectValue(document.getElementById("answer-mode-selector"));
    const segment = segmentInput.value?.trim();
    const question = questionInput.value?.trim();
    const answer =
      multipleChoice ||
      (() => {
        if (mode === "input") {
          return answerInput.value?.trim();
        } else if (mode === "math") {
          return convertLatexToAsciiMath(mf.value?.trim());
        } else if (mode === "set") {
          var values = "";
          var setInputs = document.querySelectorAll('[data-set-input]');
          setInputs.forEach(a => {
            if ((a.value.length > 0) && (a.value != ' ')) values += `"${a.value.replaceAll(',', '').trim()}", `;
          });
          values = values.slice(0, -2);
          switch (currentSetType) {
            case "brackets":
              values = `{${values}}`;
              break;
            case "vector":
              values = `<${values}>`;
              break;
            case "array":
              values = `[${values}]`;
              break;
            case "coordinate":
              values = `(${values})`;
              break;
            case "product":
              values = `⟨${values}⟩`;
              break;
            default:
              break;
          };
          return values;
        } else if (mode === "matrix") {
          var matrix = [];
          var matrixRows = document.querySelectorAll('#matrix [data-matrix-row]');
          matrixRows.forEach(row => {
            var matrixRow = [];
            row.querySelectorAll('[data-matrix-column]').forEach(input => {
              var value = input.value?.trim();
              if (value.length > 0) {
                matrixRow.push(value);
              } else {
                matrixRow.push("");
              }
            });
            matrix.push(matrixRow);
          });
          var matrixString = JSON.stringify(matrix);
          return matrixString;
        }
      })();
    if (storage.get("code")) {
      if (segment && question && answer) {
        submit();
      }
      if (!answer) {
        if (mode === "input") {
          answerInput.classList.add("attention");
          answerInput.focus();
          setTimeout(() => {
            document.getElementById("submit-button").disabled = false;
          }, 3000);
        } else if (mode === "math") {
          mf.classList.add("attention");
          mf.focus();
          setTimeout(() => {
            document.getElementById("submit-button").disabled = false;
          }, 3000);
        } else if (mode === "set") {
          setInput.classList.add("attention");
          setInput.focus();
          setTimeout(() => {
            document.getElementById("submit-button").disabled = false;
          }, 3000);
        } else if (mode === "matrix") {
          document.querySelector('#matrix [data-matrix-row]:first-child [data-matrix-column]').classList.add("attention");
          document.querySelector('#matrix [data-matrix-row]:first-child [data-matrix-column]').focus();
          setTimeout(() => {
            document.getElementById("submit-button").disabled = false;
          }, 3000);
        }
      }
      if (!question) {
        questionInput.classList.add("attention");
        questionInput.focus();
        setTimeout(() => {
          document.getElementById("submit-button").disabled = false;
        }, 3000);
      }
    } else {
      ui.view("settings/code");
      setTimeout(() => {
        document.getElementById("submit-button").disabled = false;
      }, 3000);
    }
    function submit() {
      submitClick(storage.get("code"), segment, question, answer, mode);
    };
  };

  // Submit check
  document.getElementById("submit-button")?.addEventListener("click", () => processCheck());

  // Remove attention ring when user types in either input
  segmentInput?.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });
  questionInput?.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });
  answerInput?.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });
  mf?.addEventListener("input", (e) => {
    e.target.classList.remove("attention");
  });

  // Prevent MathLive default behavior
  mf?.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key && (e.key == "Enter")) e.preventDefault();
  });

  // Reset inputs to default state
  function resetInputs() {
    const mode = ui.getButtonSelectValue(document.getElementById("answer-mode-selector"));
    // Reset answer inputs
    answerInput.value = "";
    mf.value = "";
    setInputs = document.querySelectorAll('[data-set-input]');
    if (setInputs.length > 1) {
      var a = 0;
      setInputs.forEach(s => {
        if (a > 0) {
          s.remove();
        } else {
          s.value = '';
        }
        a++;
      });
    }
    document.querySelector('[data-answer-mode="set"] .button-grid:has([data-set-input])').style.flexWrap = 'nowrap';
    resetMatrix();
    // Switch input mode (exit multiple choice)
    answerMode(mode);
    multipleChoice = null;
    autocomplete.update();
    // Focus input element
    // answerInput.focus();
  }

  // Check answer
  async function submitClick(code, segment, question, answer, mode) {
    if (history.find(r => (String(r.segment) === String(segment)) && (String(r.question_id) === String(question)) && (r.status === 'Correct'))) {
      window.scroll(0, 0);
      ui.setUnsavedChanges(false);
      setTimeout(() => {
        document.getElementById("submit-button").disabled = false;
      }, 3000);
      return ui.modeless(`<i class="bi bi-exclamation-lg"></i>`, 'Already Correct');
    }
    ui.setUnsavedChanges(true);
    ui.toast("Submitting check...", 10000, "info", "bi bi-hourglass-split");
    var storageClickMode = "text";
    if (mode === "math" && !multipleChoice) {
      storageClickMode = "latex";
    } else if (mode === "set" && !multipleChoice) {
      storageClickMode = "array";
    } else if (mode === "matrix" && !multipleChoice) {
      storageClickMode = "matrix";
    }
    await fetch(domain + '/check_answer', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        "response": answer,
        "segment": segment,
        "question_id": question,
        "seat": code,
        "mode": storageClickMode
      })
    })
      .then(r => r.json())
      .then(async r => {
        ui.setUnsavedChanges(false);
        window.scroll(0, 0);
        ui.clearToasts();
        if (typeof r.correct != 'undefined') {
          pets.playMood(r.correct ? "happy1" : "sad1");
          ui.modeless(`<i class="bi bi-${(r.correct) ? 'check' : 'x'}-lg"></i>`, (r.correct) ? 'Correct' : 'Try Again', r.reason || null);
        } else if (typeof r.error != 'undefined') {
          ui.modeless(`<i class="bi bi-exclamation-triangle"></i>`, 'Error');
        } else {
          ui.modeless(`<i class="bi bi-hourglass"></i>`, "Submitted, Awaiting Scoring");
        }
        resetInputs();
        await auth.bulkLoad(["courses", "segments", "questions", "responses"], storage.get("code"), storage.get("password"));
        await storage.idbReady;
        const _cache = (await storage.idbGet('cache')) || storage.get('cache') || {};
        history = (_cache).responses || [];
        await updateHistory()
          .catch(error => {
            if (storage.get("developer")) {
              alert(`Error @ checker.js: ${error.message}`);
            } else {
              ui.reportBugModal(null, String(error.stack));
            }
          });
        await updateSegment(null, true)
          .catch(error => {
            if (storage.get("developer")) {
              alert(`Error @ checker.js: ${error.message}`);
            } else {
              ui.reportBugModal(null, String(error.stack));
            }
          });
        if ((typeof r.correct === 'undefined') || r.correct || (typeof r.error !== 'undefined')) {
          nextQuestion(null, true);
        } else {
          updateQuestion();
        }
        themes.renderStore()
          .catch(error => {
            if (storage.get("developer")) {
              alert(`Error @ checker.js: ${error.message}`);
            } else {
              ui.reportBugModal(null, String(error.stack));
            }
          });
        setTimeout(() => {
          document.getElementById("submit-button").disabled = false;
        }, 3000);
      })
      .catch(() => {
        setTimeout(() => {
          document.getElementById("submit-button").disabled = false;
        }, 3000);
        ui.view("api-fail");
      })
    ui.reloadUnsavedInputs();
    if (location.hash === '#history') {
      await refreshFeedback(true);
    } else {
      openDueSegment();
    }
  }

  // Limit seat code input to integers
  document.querySelector(".code-input")?.addEventListener("input", (e) => {
    e.target.value = parseInt(e.target.value) || "";
  });

  // Save seat code on enter
  document.querySelector(".code-input")?.addEventListener("keydown", (e) => {
    if (!e.key) return;
    if (e.key == "Enter") {
      e.preventDefault();
      setTimeout(() => {
        saveCode();
      }, 100);
    }
  });

  // Save seat code button
  document.querySelector(".save-code-button")?.addEventListener("click", saveCode);

  // Save seat code
  async function saveCode() {
    const input = document.querySelector(".code-input").value;
    if (isAddingAccount()) {
      await submitAddedAccount(input);
      return;
    }
    // Tests for valid seat code
    const regex = /^[1-9][0-9][0-9]$/;
    if (regex.test(input)) {
      if (input.includes('0') || !/^[1-9][1-6][1-5]$/.test(input)) {
        ui.view("");
        var reservedSeatCodeModal = ui.modal({
          title: 'Reserved Seat Code',
          body: '<p>An invalid seat code was entered. Are you sure you want to use this code?</p>',
          buttons: [
            {
              text: 'Back',
              class: 'cancel-button',
              onclick: () => {
                ui.view("");
                ui.setUnsavedChanges(true);
                ui.view("settings/code");
                document.querySelector(".code-input").focus();
              }
            },
            {
              text: `Use ${input}`,
              class: 'submit-button',
              onclick: async () => {
                if (storage.get("code") !== input) await auth.clearBulkLoad();
                storage.set("code", input);
                init();
                // Close all modals
                ui.view("");
                // Update URL parameters with seat code
                const params = new URLSearchParams(window.location.search);
                params.set("code", input);
                ui.setUnsavedChanges(false);
              },
              close: true,
            },
          ],
        });
        reservedSeatCodeModal.querySelector('.submit-button').focus();
      } else {
        // Close all modals
        ui.view("");
        if (storage.get("code") !== input) await auth.clearBulkLoad();
        storage.set("code", input);
        init();
        // Update URL parameters with seat code
        const params = new URLSearchParams(window.location.search);
        params.set("code", input);
        ui.setUnsavedChanges(false);
      };
    } else {
      ui.view("");
      ui.alert("Error", "Seat code isn't possible");
    }
  }

  document.getElementById("link-seat-password")?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      setTimeout(() => saveCode(), 0);
    }
  });

  // Update elements with new seat code
  async function updateCode() {
    const code = storage.get("code");
    document.querySelector(".code-input").value = storage.get("code");
    document.querySelectorAll("span.code").forEach((element) => {
      element.innerHTML = storage.get("code");
    });
    document.title = `Virtual Checker (${storage.get("code")})`;
    const periodRange = getExtendedPeriodRange(null, Number(code.slice(0, 1)));
    if (!(await auth.bulkLoad(["courses", "segments", "questions", "responses"], storage.get("code"), storage.get("password"), false, false, () => {
      ui.view("api-fail");
    }))) return;
    await storage.idbReady;
    const bulkLoad = (await storage.idbGet('cache')) || storage.get("cache") || {};
    courses = bulkLoad.courses;
    segmentsArray = bulkLoad.segments;
    questionsArray = bulkLoad.questions;
    themes.showBirthday(bulkLoad.birthday);
    maybeShowWrapped();
    const course = courses.find(c => JSON.parse(c.periods).includes(Number(code.slice(0, 1))));
    if (course) {
      ui.view();
    } else {
      ui.startLoader();
      return ui.view("no-course");
    }
    if (document.querySelector(".course-input")) document.querySelector(".course-input").value = course.name || "Unknown Course";
    if (document.querySelector('[data-syllabus-download]')) {
      if (course.syllabus) {
        document.querySelector('[data-syllabus-download]').removeAttribute('hidden');
        document.querySelector('[data-syllabus-download]').addEventListener('click', () => {
          window.open(course.syllabus, '_blank');
        });
      } else {
        document.querySelector('[data-syllabus-download]').setAttribute('hidden', '');
      }
    }
    if (document.querySelector('.alert')) {
      var checker_announcement = JSON.parse(course.checker_announcement || '{}');
      if ((checker_announcement.image || checker_announcement.title || checker_announcement.content || checker_announcement.link) && (checker_announcement.expires ? new Date(`${checker_announcement.expires}T${extendedSchedule[Number(code.slice(0, 1))][1]}:00`) > new Date() : true)) {
        document.querySelector('.alert').removeAttribute('hidden');
        document.querySelector('.alert').classList = `alert ${checker_announcement.layout || ''}`;
        if (checker_announcement.image) {
          document.querySelector('.alert img').removeAttribute('hidden');
          document.querySelector('.alert img').src = checker_announcement.image;
          mediumZoom(document.querySelector('.alert img'), {
            background: "transparent"
          });
        } else {
          document.querySelector('.alert img').setAttribute('hidden', '');
        }
        document.querySelector('.alert h3').innerText = checker_announcement.title || 'Announcement';
        if (checker_announcement.content) {
          document.querySelector('.alert p').removeAttribute('hidden');
          document.querySelector('.alert p').innerText = checker_announcement.content;
        } else {
          document.querySelector('.alert p').setAttribute('hidden', '');
        }
        if (checker_announcement.link) {
          document.querySelector('.alert button').removeAttribute('hidden');
          document.querySelector('.alert button').innerHTML = `${checker_announcement.linkTitle || 'Go'} <i class="bi bi-arrow-right-short"></i>`;
          document.querySelector('.alert button').addEventListener('click', () => {
            window.open(checker_announcement.link, '_blank');
          });
        } else {
          document.querySelector('.alert button').setAttribute('hidden', '');
          document.querySelector('.alert button').removeEventListener('click', () => { });
        }
      } else {
        document.querySelector('.alert').setAttribute('hidden', '');
      }
    }
    courseSegmentsArray = segmentsArray.filter(s => String(s.course) === String(course.id));
    segments.innerHTML = '';
    courseSegmentsArray.sort((a, b) => a.order - b.order).forEach(segment => {
      const option = document.createElement('option');
      option.value = segment.id;
      var questionStatuses = [];
      JSON.parse(segment.question_ids).forEach(questionId => {
        const question = questionsArray.find(q => String(q.id) === String(questionId.id));
        if (question) {
          var highestStatus = "";
          var questionResponses = history.filter(r => String(r.question_id) === String(questionId.id));
          if (questionResponses.find(r => r.status === 'Correct')) {
            highestStatus = 'Correct';
          } else if (questionResponses.find(r => r.status.includes('Unknown'))) {
            highestStatus = 'Awaiting Scoring';
          } else if (questionResponses.find(r => r.status === 'Incorrect')) {
            highestStatus = 'In Progress';
          }
          questionStatuses.push({ "segment": segment.id, "question": questionId.id, "status": highestStatus, "nonscored": question.nonscored });
        }
      });
      const allQuestionsCorrect = (JSON.parse(segment.question_ids).length > 0) && questionStatuses.every(question => (question.status === 'Correct') || question.nonscored);
      option.innerHTML = `${segment.number} - ${segment.name}${segment.due ? ` (Due ${new Date(`${segment.due}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })})` : ''}${allQuestionsCorrect ? ' [MASTERY]' : ''}`;
      option.setAttribute('due', segment.due || '');
      segments.append(option);
    });
    const today = new Date();
    const todayString = today.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    const sortedSegments = courseSegmentsArray.filter(s => s.due).sort((a, b) => new Date(`${a.due}T00:00:00`) - new Date(`${b.due}T00:00:00`));
    segments.value = sortedSegments.find(s => {
      const dueDate = new Date(`${s.due}T00:00:00`);
      return dueDate.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }) === todayString && today.getTime() <= periodRange[1];
    })?.id || sortedSegments.find(s => {
      const dueDate = new Date(`${s.due}T00:00:00`);
      return dueDate.getTime() > periodRange[1];
    })?.id || (sortedSegments.every(s => new Date(`${s.due}T00:00:00`) < today) ? sortedSegments[sortedSegments.length - 1]?.id : null) || sortedSegments[0]?.id || courseSegmentsArray[0]?.id;
    segments.removeEventListener("change", updateSegment);
    segments.addEventListener("change", updateSegment);
    // Update history feed
    await storage.idbReady;
    history = ((await storage.idbGet('cache')) || storage.get("cache") || {}).responses || [];
    await updateHistory()
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ clicker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    await updateSegment()
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ clicker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    // Show clear data fix guide
    // if (storage.get("created")) {
    //   document.querySelector(`[data-modal-view="clear-data-fix"]`).remove();
    // } else {
    //   storage.set("created", Date.now());
    // }
    // Focus segment input
    if (segmentInput) segmentInput.focus();
    // Set default answer mode
    answerMode("input");
    // Focus answer input
    document.getElementById("answer-suggestion").addEventListener("click", () => answerInput.focus());
    document.querySelector("[data-sync]").addEventListener("click", () => auth.syncManual());
    ui.reloadUnsavedInputs();
    // Render Theme Store
    themes.renderStore()
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  }

  async function updateSegment(event, sameSegment = false) {
    const selectedSegment = courseSegmentsArray.find(s => String(s.id) === String(segments.value));
    const selectedQuestionOption = questions.querySelector('option:checked');
    questions.innerHTML = '';
    if (!selectedSegment) return updateQuestion();
    var questionStatuses = [];
    JSON.parse(selectedSegment.question_ids).forEach(questionId => {
      const question = questionsArray.find(q => String(q.id) === String(questionId.id));
      if (question && !questionsArray.find(q => String(q.stem) === String(questionId.id))) {
        const questionOption = document.createElement('option');
        questionOption.value = questionId.id;
        questionOption.innerHTML = questionId.name;
        var highestStatus = "";
        var highestStatusClass = "";
        if (!question.nonscored) {
          var questionResponses = history.filter(r => String(r.question_id) === String(questionId.id));
          if (questionResponses.find(r => r.status === 'Correct')) {
            highestStatus = 'Correct';
            highestStatusClass = 'correct';
          } else if (questionResponses.find(r => r.status.includes('Unknown'))) {
            highestStatus = 'Awaiting Scoring';
            highestStatusClass = 'pending';
          } else if (questionResponses.find(r => r.status === 'Incorrect')) {
            highestStatus = 'In Progress';
            highestStatusClass = 'incorrect';
          }
        }
        if (highestStatus !== "") {
          questionOption.innerHTML += ` - ${ui.getNotifications().includes(Number(questionId.id)) ? '* ' : ''}${question.nonscored ? 'Non-scoring' : highestStatus}`;
        } else if (question.nonscored) {
          questionOption.innerHTML += ` - Non-scoring`;
        }
        if (highestStatusClass !== "") questionOption.classList.add(highestStatusClass);
        questionStatuses.push({ "segment": selectedSegment.id, "question": questionId.id, "status": highestStatus, "nonscored": question.nonscored });
        questions.append(questionOption);
      }
    });
    if (sameSegment && selectedQuestionOption) questions.value = selectedQuestionOption.value;
    document.querySelector('[data-segment-due]').setAttribute('hidden', '');
    if (selectedSegment.due) {
      document.querySelector('[data-segment-due]').innerHTML = `<i class="bi bi-calendar3"></i> Due ${new Date(`${selectedSegment.due}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}`;
      if (document.querySelector('[data-segment-due]')._interval) clearInterval(document.querySelector('[data-segment-due]')._interval);
      document.querySelector('[data-segment-due]')._interval = setInterval(() => {
        if (!storage.get("code")) return;
        const periodRange = getExtendedPeriodRange(null, Number(storage.get("code").slice(0, 1)));
        const timeObj = new Date(periodRange[0]);
        const dateObj = new Date(`${selectedSegment.due}T00:00:00`);
        const dueTime = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), timeObj.getHours(), timeObj.getMinutes(), timeObj.getSeconds()).getTime();
        const currentTime = new Date().getTime();
        var timeDiff = dueTime - currentTime;
        var prefix = 'in ';
        var suffix = '';
        if (timeDiff < 0) {
          timeDiff = Math.abs(timeDiff);
          prefix = 'Past due - ';
          suffix = ' ago';
        }
        const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);
        var timeString = prefix;
        if (days > 0) timeString += `${days} day${days > 1 ? 's' : ''}, `;
        if (hours > 0) timeString += `${hours} hour${hours > 1 ? 's' : ''}, `;
        if (minutes > 0) timeString += `${minutes} minute${minutes !== 1 ? 's' : ''}, `;
        if (hours === 0) timeString += `${seconds} second${seconds !== 1 ? 's' : ''}, `;
        document.querySelector('[data-segment-due]').innerHTML = `<i class="bi bi-calendar3"></i> Due ${new Date(`${selectedSegment.due}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })} (${timeString.slice(0, -2)}${suffix})`;
      }, 1000);
      document.querySelector('[data-segment-due]').removeAttribute('hidden');
    };
    questions.removeEventListener("change", updateQuestion);
    questions.addEventListener("change", updateQuestion);
    await updateQuestion()
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
    const count = 200;
    const textColor = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
    var defaults = {
      origin: {
        y: 1
      },
      shapes: [
        confetti.shapeFromText({ text: '➕' }),
        confetti.shapeFromText({ text: '➖' }),
        confetti.shapeFromText({ text: '✖️' }),
        confetti.shapeFromText({ text: '➗' }),
        confetti.shapeFromText({ text: '0️⃣' }),
        confetti.shapeFromText({ text: '1️⃣' }),
        confetti.shapeFromText({ text: '2️⃣' }),
        confetti.shapeFromText({ text: '3️⃣' }),
        confetti.shapeFromText({ text: '4️⃣' }),
        confetti.shapeFromText({ text: '5️⃣' }),
        confetti.shapeFromText({ text: '6️⃣' }),
        confetti.shapeFromText({ text: '7️⃣' }),
        confetti.shapeFromText({ text: '8️⃣' }),
        confetti.shapeFromText({ text: '9️⃣' }),
        confetti.shapeFromText({ text: '🔢' }),
        confetti.shapeFromText({ text: '📐' }),
        confetti.shapeFromText({ text: '📏' }),
        confetti.shapeFromText({ text: '📊' }),
        confetti.shapeFromText({ text: '📈' }),
        confetti.shapeFromText({ text: '📉' }),
        confetti.shapeFromText({ text: '🔣' }),
        confetti.shapeFromText({ text: '✅' }),
        confetti.shapeFromText({ text: '☑️' }),
        confetti.shapeFromText({ text: '✔️' }),
      ],
    };
    document.getElementById("segment-completed").setAttribute('hidden', '');
    document.getElementById("segment-completed").querySelector('ul').innerHTML = '';
    document.getElementById("segment-completed").classList.remove('incomplete');
    document.getElementById("segment-completed").classList.remove('complete');
    document.getElementById("segment-completed").classList.remove('mastery');
    if (questions.querySelectorAll('option').length > 0) {
      questionStatuses.forEach(question => {
        const questionId = questionsArray.find(q => String(q.id) === String(question.question));
        const questionText = `${JSON.parse(selectedSegment.question_ids).find(q => String(q.id) === String(question.question))?.name || questionId.number} - ${question.nonscored ? 'Non-scored' : (question.status || 'Not Completed')}`;
        const li = document.createElement('li');
        if (question.status === 'Correct') {
          li.innerHTML = `<i class="bi bi-check-lg"></i> ${questionText}`;
        } else if ((question.status === 'Awaiting Scoring') || (question.status === 'In Progress')) {
          li.innerHTML = `<i class="bi bi-hourglass-split"></i> ${questionText}`;
        } else {
          li.innerHTML = `<i class="bi bi-hourglass"></i> ${questionText}`;
        }
        document.getElementById("segment-completed").querySelector('ul').append(li);
      });
    }
    if ((questions.querySelectorAll('option').length > 0) && questionStatuses.every(question => (question.status === 'Correct') || question.nonscored)) {
      document.getElementById("segment-completed").classList.add('mastery');
      document.getElementById("segment-completed").removeAttribute('hidden');
      uniqueSymbols.forEach(symbol => {
        defaults.shapes.push(confetti.shapeFromText({ text: symbol, color: textColor }));
      });
      function fire(particleRatio, opts) {
        confetti(
          Object.assign({}, defaults, opts, {
            particleCount: Math.floor(count * particleRatio),
          })
        );
      };
      setTimeout(() => {
        fire(0.25, {
          spread: 26,
          startVelocity: 55,
          scalar: 0.5,
        });
        fire(0.2, {
          spread: 60,
          scalar: 0.5,
        });
        fire(0.35, {
          spread: 100,
          decay: 0.91,
          scalar: 1.3,
        });
        fire(0.1, {
          spread: 120,
          startVelocity: 25,
          decay: 0.92,
          scalar: 1.7,
        });
        fire(0.1, {
          spread: 120,
          startVelocity: 45,
          scalar: 1.5,
        });
      }, 100);
    } else if (questionStatuses.every(question => question.status)) {
      document.getElementById("segment-completed").classList.add('complete');
      document.getElementById("segment-completed").removeAttribute('hidden');
    } else {
      document.getElementById("segment-completed").classList.add('incomplete');
    }
    document.getElementById("segments-completed").setAttribute('hidden', '');
    document.getElementById("segments-completed").querySelector('ul').innerHTML = '';
    document.getElementById("segments-completed").classList.remove('incomplete');
    document.getElementById("segments-completed").classList.remove('complete');
    document.getElementById("segments-completed").classList.remove('mastery');
    if (courseSegmentsArray && courseSegmentsArray.length > 0) {
      var anyQuestionsInCourse = false;
      const masterySegments = [];
      const completedSegments = [];
      courseSegmentsArray.forEach(segment => {
        const questionIds = JSON.parse(segment.question_ids || '[]');
        const segmentQuestions = questionIds.map(qi => questionsArray.find(q => String(q.id) === String(qi.id))).filter(q => q && !questionsArray.find(q2 => String(q2.stem) === String(q.id)) && !q.nonscored);
        const totalQuestions = segmentQuestions.length;
        if (totalQuestions > 0) anyQuestionsInCourse = true;
        var correctCount = 0;
        var attemptedCount = 0;
        var correctAndIncorrectCount = 0;
        segmentQuestions.forEach(q => {
          const questionHistory = history.filter(r => String(r.segment) === String(segment.id) && String(r.question_id) === String(q.id));
          if (questionHistory.length > 0) {
            var lastQuestionResponse = questionHistory.sort((a, b) => b.timestamp - a.timestamp)[0];
            attemptedCount += 1;
            if (q.nonscored) {
              correctCount += 1;
            } else {
              if (questionHistory.find(r => r.status === 'Correct')) {
                correctCount += 1;
                correctAndIncorrectCount += 1;
              } else if (lastQuestionResponse.status === 'Incorrect') {
                correctAndIncorrectCount += 1;
              }
            }
          }
        });
        if (totalQuestions > 0) {
          masterySegments.push(correctCount === totalQuestions);
          completedSegments.push(attemptedCount === totalQuestions);
        }
        var statusLabel = 'Not Started';
        var icon = '<i class="bi bi-hourglass"></i>';
        if (totalQuestions === 0) {
          statusLabel = 'No Questions';
          icon = '<i class="bi bi-dash-circle"></i>';
        } else if (correctCount === totalQuestions) {
          statusLabel = 'Mastery';
          icon = '<i class="bi bi-patch-check"></i>';
        } else if (attemptedCount === totalQuestions) {
          statusLabel = 'Completed';
          icon = '<i class="bi bi-check2-all"></i>';
        } else if (attemptedCount > 0) {
          statusLabel = 'In Progress';
          icon = '<i class="bi bi-hourglass-split"></i>';
        }
        const li = document.createElement('li');
        li.classList.add(statusLabel.replace(/\s+/g, '-').toLowerCase());
        li.style.color = (correctCount === totalQuestions) ? 'mediumseagreen' : (attemptedCount === totalQuestions) ? 'royalblue' : ((segment.due && (new Date(`${segment.due}T00:00:00`).getTime() < new Date().setHours(0, 0, 0, 0))) ? ((attemptedCount === 0) ? 'indianred' : 'darkorange') : '');
        li.innerHTML = `${icon} <b>${segment.number} - ${segment.name.length > 50 ? segment.name.substring(0, 50 - 3).trim() + '...' : segment.name}:</b><p>${statusLabel}</p><span style="float: right; font-weight: 600;">${attemptedCount}/${totalQuestions} Answered • ${correctCount}/${correctAndIncorrectCount} Correct (${(totalQuestions > 0) ? Math.round((correctCount / totalQuestions) * 100) : 0}%)</span>`;
        document.getElementById("segments-completed").querySelector('ul').append(li);
        li.addEventListener('click', () => {
          segments.value = segment.id;
          updateSegment();
        });
      });
      if (anyQuestionsInCourse && (masterySegments.length > 0) && masterySegments.every(Boolean)) {
        document.getElementById("segments-completed").classList.add('mastery');
        document.getElementById("segments-completed").removeAttribute('hidden');
      } else if (anyQuestionsInCourse && (completedSegments.length > 0) && completedSegments.every(Boolean)) {
        document.getElementById("segments-completed").classList.add('complete');
        document.getElementById("segments-completed").removeAttribute('hidden');
      } else {
        document.getElementById("segments-completed").classList.add('incomplete');
      }
    }
    ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  async function updateQuestion() {
    var question = questionsArray.find(q => String(q.id) === String(questions.value));
    questionImages.innerHTML = '';
    questionImages.classList.remove('gallery');
    nextQuestionButtons.forEach(btn => btn.disabled = true);
    prevQuestionButtons.forEach(btn => btn.disabled = true);
    document.getElementById("submit-button").disabled = true;
    document.querySelector('.hiddenOnLoad:has(.answer-container)').classList.remove('show');
    document.querySelector('[data-question-title]').setAttribute('hidden', '');
    document.querySelector('[data-question-description]').setAttribute('hidden', '');
    document.querySelector('[data-question-description]').innerHTML = '';
    const feedContainer = document.querySelector('.input-group:has(> #question-history-feed)');
    feedContainer.classList.remove('show');
    feedContainer.setAttribute('hidden', '');
    document.getElementById('answer-mode-selector').removeAttribute('hidden');
    document.getElementById('attachments-view-mode').removeAttribute('hidden');
    if (!question) {
      questionImages.innerHTML = '<p style="margin-bottom: -12px;">There are no questions in this segment.</p>';
      document.getElementById('answer-mode-selector').setAttribute('hidden', '');
      document.getElementById('attachments-view-mode').setAttribute('hidden', '');
      return;
    }
    document.title = `Virtual Checker (${storage.get("code")}) - #${JSON.parse(segmentsArray.find(s => String(s.id) === segmentInput.value)?.question_ids || [])?.find(q => String(q.id) === String(question.id))?.number || question.number || question.id} in Segment ${segmentsArray.find(s => String(s.id) === segmentInput.value).number}: ${segmentsArray.find(s => String(s.id) === segmentInput.value).name}`;
    if ((question.question.length > 0) && (question.question != ' ')) {
      if (question.latex) {
        document.querySelector('[data-question-title]').innerHTML = convertLatexToMarkup(question.question);
        renderMathInElement(document.querySelector('[data-question-title]'));
      } else {
        document.querySelector('[data-question-title]').innerText = question.question;
      };
      document.querySelector('[data-question-title]').removeAttribute('hidden');
    }
    const stem = question.stem ? (questionsArray.find(q => String(q.id) === String(question.stem)) || null) : null;
    if ((question.description && question.description.includes('ops') && (question.description != '{"ops":[{"insert":"\\n"}]}') && JSON.parse(question.description)) || (stem && stem.description && stem.description.includes('ops') && (stem.description != '{"ops":[{"insert":"\\n"}]}') && JSON.parse(stem.description))) {
      var textarea = document.createElement('div');
      document.querySelector('[data-question-description]').appendChild(textarea);
      var quill = new Quill(textarea, {
        readOnly: true,
        modules: {
          syntax: true,
          toolbar: false,
          fazEmoji: {
            collection: 'fluent-emoji',
          },
        },
        theme: 'snow'
      });
      quill.setContents({
        'ops': [...JSON.parse(stem?.description || '{"ops":[]}').ops, ...JSON.parse(question.description).ops]
      });
      document.querySelector('[data-question-description]').removeAttribute('hidden');
    }
    [...JSON.parse(stem?.images || '[]'), ...JSON.parse(question.images)].forEach(image => {
      var i = document.createElement('img');
      i.src = image;
      questionImages.append(i);
      mediumZoom(i, {
        background: "transparent"
      });
    });
    ui.setButtonSelectValue(document.getElementById("attachments-view-mode"), (JSON.parse(question.images).length > 5) ? "gallery" : "default");
    if (JSON.parse(question.images).length > 5) questionImages.classList.add('gallery');

    const questionOptions = questions.querySelectorAll('option');
    const selectedQuestionOption = questions.querySelector('option:checked');

    if (questionOptions.length > 0) {
      const selectedQuestionOptionIndex = Array.from(questionOptions).indexOf(selectedQuestionOption);
      nextQuestionButtons.forEach(btn => btn.disabled = selectedQuestionOptionIndex === questionOptions.length - 1);
      prevQuestionButtons.forEach(btn => btn.disabled = selectedQuestionOptionIndex === 0);
      document.querySelector('.hiddenOnLoad:has(.answer-container)').classList.add('show');
      document.getElementById("submit-button").disabled = false;
    }

    resetInputs();

    const feed = document.getElementById('question-history-feed');
    var latestResponses = history.filter(r => (String(r.segment) === String(segments.value)) && (String(r.question_id) === String(question.id))).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    feed.innerHTML = "";
    if (latestResponses.length > 0) {
      latestResponses.forEach(r => {
        if (r.error) {
          console.log(r.error);
          return;
        }
        const button = document.createElement("button");
        button.id = `question-history-response-${r.id}`;
        button.dataset.responseId = r.id;
        button.classList = (r.status === "Incorrect") ? 'incorrect' : (r.status === "Correct") ? 'correct' : '';
        if (r.flagged) button.classList.add('flagged');
        if (r.review_later) button.classList.add('reviewLater');
        var response = `<b>Status:</b> ${r.status.includes('Unknown') ? r.status.split('Unknown, ')[1] : r.status} at ${unixToString(r.timestamp)}${(r.reason) ? `</p>\n<p><b>Response:</b> ${r.reason}<br>` : ''}</p><div data-modal-actions style="margin-top: -0.25rem;"><button data-flag-response><i class="bi bi-flag-fill"></i> ${r.flagged ? 'Unflag Response' : 'Report Error'}</button><button data-review-later-response><i class="bi ${r.review_later ? 'bi-bookmark-check-fill' : 'bi-bookmark-plus-fill'}"></i> ${r.review_later ? 'Mark Reviewed' : 'Review Later'}</button></div>`;
        switch (r.mode) {
          case 'latex':
            button.innerHTML = `${convertLatexToMarkup(r.response)}\n<p class="hint">(Equation may not display properly)</p>\n<p>${response}`;
            break;
          case 'array':
            button.innerHTML = `<p>${JSON.parse(`[${r.response.slice(1, -1).split(', ')}]`).join(', ')}</p>\n<p>${response}`;
            break;
          case 'matrix':
            button.innerHTML = `<p>${JSON.stringify(JSON.parse(r.response).map(innerArray => innerArray.map(numString => String(numString)))).replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']')}</p>\n<p>${response}`;
            break;
          default:
            button.innerHTML = `<p>${escapeHTML(r.response)}</p>\n<p>${response}`;
            break;
        }
        feed.prepend(button);
        renderMathInElement(button);
        // Resubmit check
        button.addEventListener("click", async (event) => {
          if (event.target.hasAttribute('data-flag-response')) return r.flagged ? unflagResponse(event, true) : flagResponse(event, true);
          if (event.target.hasAttribute('data-review-later-response')) return r.review_later ? unReviewLaterResponse(event, true) : reviewLaterResponse(event, true);
          await resubmitCheck(r)
            .catch(error => {
              if (storage.get("developer")) {
                alert(`Error @ checker.js: ${error.message}`);
              } else {
                ui.reportBugModal(null, String(error.stack));
              }
            });
          window.scrollTo(0, document.body.scrollHeight);
        });
      });
      feedContainer.removeAttribute('hidden');
      feedContainer.classList.add('show');
      if (latestResponses.length > 2) {
        feed.style.maxHeight = `calc(${Array.from(feed.children).slice(-2).reduce((acc, el) => acc + el.offsetHeight, 0)}px + 0.25rem)`;
        feed.scrollTop = feed.scrollHeight;
      }
    } else {
      feedContainer.classList.remove('show');
    }

    if (ui.getNotifications().includes(question.id)) {
      await clearNotifications([question.id])
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ checker.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      await ui.setNotifications(ui.getNotifications().filter(notification => notification !== question.id))
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ checker.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      await updateSegment(null, true)
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ checker.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
    }

    ui.setUnsavedChanges(false);
    ui.reloadUnsavedInputs();
  }

  function prevQuestion() {
    const questionOptions = questions.querySelectorAll('option');
    const selectedQuestionOption = questions.querySelector('option:checked');
    const selectedQuestionOptionIndex = Array.from(questionOptions).indexOf(selectedQuestionOption);
    if (selectedQuestionOptionIndex > 0) {
      questionOptions[selectedQuestionOptionIndex - 1].selected = true;
      updateQuestion();
    }
  }

  function nextQuestion(event, nextBlank = false) {
    const questionOptions = questions.querySelectorAll('option');
    const selectedQuestionOption = questions.querySelector('option:checked');
    const selectedQuestionOptionIndex = Array.from(questionOptions).indexOf(selectedQuestionOption);
    var questionStatuses = [];
    questionOptions.forEach(questionId => {
      if (questionsArray.find(q => String(q.stem) === String(questionId.value))) return;
      var question = questionsArray.find(q => String(q.id) === String(questionId.value));
      if (question) {
        var highestStatus = "";
        var questionResponses = history.filter(r => String(r.question_id) === String(questionId.value));
        if (questionResponses.find(r => r.status === 'Correct')) {
          highestStatus = 'Correct';
        } else if (questionResponses.find(r => r.status.includes('Unknown'))) {
          highestStatus = 'Awaiting Scoring';
        } else if (questionResponses.find(r => r.status === 'Incorrect')) {
          highestStatus = 'In Progress';
        }
        questionStatuses.push({ "question": questionId.value, "status": highestStatus });
      }
    });
    let nextIndex = -1;
    for (var i = selectedQuestionOptionIndex + 1; i < Array.from(questionOptions).length; i++) {
      const qOpt = Array.from(questionOptions)[i];
      const statusObj = questionStatuses.find(q => q.question === qOpt.value);
      if (!statusObj || !statusObj.status) {
        nextIndex = i;
        break;
      }
    }
    if (nextBlank && nextIndex !== -1) {
      Array.from(questionOptions)[nextIndex].selected = true;
      updateQuestion();
    } else if (selectedQuestionOptionIndex < questionOptions.length - 1) {
      questionOptions[selectedQuestionOptionIndex + 1].selected = true;
      updateQuestion();
    } else if ((questionOptions.length > 0) && questionStatuses.every(question => question.status)) {
      updateSegment();
    }
  }

  document.querySelectorAll('[data-prev-question]').forEach(p => p.addEventListener('click', prevQuestion));
  document.querySelectorAll('[data-next-question]').forEach(p => p.addEventListener('click', nextQuestion));

  // Show multiple choice card
  document.querySelectorAll("[data-multiple-choice]").forEach((button) => {
    const descriptions = {
      "a": ["Agree", "True", "Yes"],
      "b": ["Disagree", "False", "No"],
      "c": ["Both", "Always"],
      "d": ["Neither", "Never"],
      "e": ["Sometimes", "Cannot be determined", "Does not exist"],
    };
    button.addEventListener("click", (e) => {
      ui.setUnsavedChanges(true);
      const choice = e.target.getAttribute("data-multiple-choice");
      // Set content of multiple choice card
      const content = document.querySelector(`[data-answer-mode="choice"]>div`);
      content.innerHTML = `<p><b>Choice ${choice.toUpperCase()}</b></p>
  <p>Equivalent to submitting</p>
  <p>${descriptions[choice].join(", ")}</p>`;
      // Show multiple choice card
      answerMode("choice");
      multipleChoice = `CHOICE ${choice.toUpperCase()}`;
    });
  });

  // Hide multiple choice card
  if (document.getElementById("remove-choice-button")) {
    document.getElementById("remove-choice-button").addEventListener("click", () => {
      answerMode(ui.getButtonSelectValue(document.getElementById("answer-mode-selector")));
      multipleChoice = null;
    });
  }

  // Set answer mode
  function answerMode(mode) {
    const current = document.querySelector(`[data-answer-mode="${currentAnswerMode}"]`);
    const fromHeight = current?.getBoundingClientRect().height;

    if (currentAnswerMode == mode) return;
    document.querySelectorAll("[data-answer-mode]").forEach((item) => {
      if (item.getAttribute("data-answer-mode") == mode) {
        item.style.removeProperty("display");
      } else {
        item.style.display = "none";
      }
    });

    // Animate container
    const container = document.querySelector(".answer-container");
    const target = document.querySelector(`[data-answer-mode="${mode}"]`);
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

    // target?.querySelector('input, textarea, math-field')?.focus();

    currentAnswerMode = mode;
  }

  document.querySelector('[data-modal-view="history"]')?.addEventListener("click", async () => {
    await updateNotifications(await updateHistory(true))
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  });

  document.getElementById("history-first")?.addEventListener("click", async () => {
    historyIndex = getHistoryDates().length - 1;
    await updateNotifications(await updateHistory())
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  });

  document.getElementById("history-backward")?.addEventListener("click", async () => {
    historyIndex++;
    await updateNotifications(await updateHistory())
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  });

  document.getElementById("history-forward")?.addEventListener("click", async () => {
    historyIndex--;
    await updateNotifications(await updateHistory())
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  });

  document.getElementById("history-last")?.addEventListener("click", async () => {
    historyIndex = 0;
    await updateNotifications(await updateHistory())
      .catch(error => {
        if (storage.get("developer")) {
          alert(`Error @ checker.js: ${error.message}`);
        } else {
          ui.reportBugModal(null, String(error.stack));
        }
      });
  });

  // Count number of unique days
  function getHistoryDates() {
    const dates = history.map((entry) => new Date(entry.timestamp).toISOString().split("T")[0]);
    const unique = [...new Set(dates)].reverse();
    return unique;
  }

  // Filter history by date
  function filterHistory(data) {
    data = data.map((entry) => {
      const day = new Date(entry.timestamp);
      const date = day.toISOString().split("T")[0];
      return { ...entry, day: day, date: date };
    });
    return data.filter((entry) => entry.date === getHistoryDates()[historyIndex]);
  }

  // Update history feed
  async function updateHistory(returnOnlyFilteredHistory = false) {
    const filteredHistory = filterHistory(history);
    if (returnOnlyFilteredHistory) return filteredHistory;
    const date =
      filteredHistory[0] &&
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(filteredHistory[0]?.day);

    // Update history navigation
    document.getElementById("history-first").disabled = historyIndex === getHistoryDates().length - 1;
    document.getElementById("history-backward").disabled = historyIndex === getHistoryDates().length - 1;
    document.getElementById("history-forward").disabled = historyIndex === 0;
    document.getElementById("history-last").disabled = historyIndex === 0;
    document.getElementById("history-date").textContent = date;

    const feed = document.getElementById("history-feed");
    feed.innerHTML = "";
    if (filteredHistory.length === 0) feed.innerHTML = "<p>Submitted checks will show up here!</p>";

    const reviewLaterFeed = document.getElementById("review-later-feed");
    reviewLaterFeed.innerHTML = "";
    if (history.filter(r => r.review_later).length === 0) reviewLaterFeed.innerHTML = "<p>Checks marked to review later will show up here!</p>";

    if ((filteredHistory.length === 0) && (history.filter(r => r.review_later).length === 0)) {
      ui.reloadUnsavedInputs();
      return filteredHistory;
    }

    var sortedHistory = history.sort((a, b) => a.timestamp - b.timestamp);
    var sortedFilteredHistory = filteredHistory.sort((a, b) => a.timestamp - b.timestamp);
    sortedHistory.filter(r => filteredHistory.find(r1 => r1.id === r.id) || r.review_later).forEach(r => {
      if (r.error) {
        console.log(r.error);
        return filteredHistory;
      }
      const button = document.createElement("button");
      button.id = `history-response-${r.id}`;
      button.dataset.responseId = r.id;
      button.classList = (r.status === "Incorrect") ? 'incorrect' : (r.status === "Correct") ? 'correct' : '';
      if (r.flagged) button.classList.add('flagged');
      if (r.review_later) button.classList.add('reviewLater');
      var response = `<b>Status:</b> ${r.status.includes('Unknown') ? r.status.split('Unknown, ')[1] : r.status}${(r.reason) ? `</p>\n<p><b>Response:</b> ${r.reason}<br>` : ''}</p>${(String(r.seatCode) === String(storage.get("code"))) ? `<div data-modal-actions style="margin-top: -0.25rem;"><button data-flag-response><i class="bi bi-flag-fill"></i> ${r.flagged ? 'Unflag Response' : 'Report Error'}</button><button data-review-later-response><i class="bi ${r.review_later ? 'bi-bookmark-check-fill' : 'bi-bookmark-plus-fill'}"></i> ${r.review_later ? 'Mark Reviewed' : 'Review Later'}</button></div>` : ''}`;
      var segmentNumber = segmentsArray.find(s => String(s.id) === String(r.segment))?.number || segmentsArray.find(s => JSON.parse(s.question_ids || [])?.find(q => String(q.id) === String(r.question_id)))?.number || null;
      var questionNumber = JSON.parse(segmentsArray.find(s => String(s.id) === String(r.segment))?.question_ids || '[]').find(q => String(q.id) === String(r.question_id))?.name || questionsArray.find(question => String(question.id) === String(r.question_id))?.number;
      if (!questionNumber) questionNumber = questionsArray.find(question => String(question.stem) === String(r.question_id))?.number;
      if (!questionNumber) questionNumber = r.question_id;
      switch (r.mode) {
        case 'latex':
          button.innerHTML = `${(String(r.seatCode) !== String(storage.get("code"))) ? `<p><b>${courses.find(c => JSON.parse(c.periods).includes(Number(String(r.seatCode).slice(0, 1))))?.name}</b></p>\n` : ''}<p><b>${segmentNumber ? `Segment ${segmentNumber}` : 'Deleted Segment'} Question #${questionNumber}.</b> ${(new Date().toDateString() === new Date(r.timestamp).toDateString()) ? unixToTimeString(r.timestamp) : unixToString(r.timestamp)} (${r.seatCode})</p>\n${convertLatexToMarkup(r.response)}\n<p class="hint">(Equation may not display properly)</p>\n<p>${response}`;
          break;
        case 'array':
          button.innerHTML = `${(String(r.seatCode) !== String(storage.get("code"))) ? `<p><b>${courses.find(c => JSON.parse(c.periods).includes(Number(String(r.seatCode).slice(0, 1))))?.name}</b></p>\n` : ''}<p><b>${segmentNumber ? `Segment ${segmentNumber}` : 'Deleted Segment'} Question #${questionNumber}.</b> ${(new Date().toDateString() === new Date(r.timestamp).toDateString()) ? unixToTimeString(r.timestamp) : unixToString(r.timestamp)} (${r.seatCode})</p>\n<p>${JSON.parse(`[${r.response.slice(1, -1).split(', ')}]`).join(', ')}</p>\n<p>${response}`;
          break;
        case 'matrix':
          button.innerHTML = `${(String(r.seatCode) !== String(storage.get("code"))) ? `<p><b>${courses.find(c => JSON.parse(c.periods).includes(Number(String(r.seatCode).slice(0, 1))))?.name}</b></p>\n` : ''}<p><b>${segmentNumber ? `Segment ${segmentNumber}` : 'Deleted Segment'} Question #${questionNumber}.</b> ${(new Date().toDateString() === new Date(r.timestamp).toDateString()) ? unixToTimeString(r.timestamp) : unixToString(r.timestamp)} (${r.seatCode})</p>\n<p>${JSON.stringify(JSON.parse(r.response).map(innerArray => innerArray.map(numString => String(numString)))).replaceAll('["', '[').replaceAll('","', ', ').replaceAll('"]', ']')}</p>\n<p>${response}`;
          break;
        default:
          button.innerHTML = `${(String(r.seatCode) !== String(storage.get("code"))) ? `<p><b>${courses.find(c => JSON.parse(c.periods).includes(Number(String(r.seatCode).slice(0, 1))))?.name}</b></p>\n` : ''}<p><b>${segmentNumber ? `Segment ${segmentNumber}` : 'Deleted Segment'} Question #${questionNumber}.</b> ${(new Date().toDateString() === new Date(r.timestamp).toDateString()) ? unixToTimeString(r.timestamp) : unixToString(r.timestamp)} (${r.seatCode})</p>\n<p>${escapeHTML(r.response)}</p>\n<p>${response}`;
          break;
      }
      if (filteredHistory.find(r1 => r1.id === r.id)) feed.prepend(button);
      const button2 = button.cloneNode(true);
      button2.id = `review-later-response-${r.id}`;
      if (r.review_later) reviewLaterFeed.prepend(button2);
      renderMathInElement(button);
      // Resubmit check
      [button, button2].forEach(b => b.addEventListener("click", async (event) => {
        if (event.target.hasAttribute('data-flag-response')) return r.flagged ? unflagResponse(event) : flagResponse(event);
        if (event.target.hasAttribute('data-review-later-response')) return r.review_later ? unReviewLaterResponse(event) : reviewLaterResponse(event);
        ui.view("");
        await resubmitCheck(r)
          .catch(error => {
            if (storage.get("developer")) {
              alert(`Error @ checker.js: ${error.message}`);
            } else {
              ui.reportBugModal(null, String(error.stack));
            }
          });
        window.scrollTo(0, document.body.scrollHeight);
        setTimeout(() => {
          document.querySelector(`[data-answer-mode="${r.mode === 'text' ? 'input' : r.mode}"]`)?.querySelector('input, textarea, math-field')?.focus();
        }, 500);
      }));
    });
    if (sortedFilteredHistory.find(r => r.flagged)) {
      var p = document.createElement("p");
      p.classList = "flagged-response-alert";
      p.innerText = "You have flagged responses to review.";
      feed.prepend(p);
    }
    ui.reloadUnsavedInputs();
    return filteredHistory;
  }

  async function resubmitCheck(r) {
    questionInput.value = r.question_id;
    switch (r.mode) {
      case 'latex':
        answerMode("math");
        ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "math");
        mf.value = r.response;
        break;
      case 'array':
        answerMode("set");
        ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "set");
        resetSetInput();
        restoredSetType = "brackets";
        switch (r.response.slice(0, 1)) {
          case "<":
            restoredSetType = "vector";
            break;
          case "[":
            restoredSetType = "array";
            break;
          case "(":
            restoredSetType = "coordinate";
            break;
          case "⟨":
            restoredSetType = "product";
            break;
          default:
            break;
        };
        ui.setButtonSelectValue(document.getElementById("set-type-selector"), restoredSetType);
        var i = 0;
        JSON.parse(`[${r.response.slice(1, -1).split(', ')}]`).forEach(a => {
          setInputs = document.querySelectorAll("[data-set-input]");
          setInputs[i].value = a;
          i++;
          if (i < r.response.slice(1, -1).split(', ').length) addSet();
        });
        break;
      case 'matrix':
        answerMode("matrix");
        ui.setButtonSelectValue(document.getElementById("answer-mode-selector"), "matrix");
        resetMatrix();
        var rows = JSON.parse(r.response);
        if (rows.length != 2) {
          if (rows.length === 1) {
            removeRow();
          } else {
            for (let i = 0; i < rows.length - 2; i++) {
              addRow();
            }
          }
        }
        var columns = rows[0].length;
        if (columns != 2) {
          if (columns === 1) {
            removeColumn();
          } else {
            for (let i = 0; i < columns - 2; i++) {
              addColumn();
            }
          }
        }
        var matrixRows = document.querySelectorAll('#matrix [data-matrix-row]');
        for (let i = 0; i < rows.length; i++) {
          for (let j = 0; j < rows[i].length; j++) {
            matrixRows[i].querySelectorAll('[data-matrix-column]')[j].value = rows[i][j];
          }
        }
        matrixRows[matrixRows.length - 1].lastChild.focus();
        break;
      default:
        answerMode("input");
        var choice = escapeHTML(r.response).match(/^CHOICE ([A-E])$/);
        if (!choice) {
          answerInput.value = r.response;
        } else {
          document.querySelector(`[data-multiple-choice="${choice[1].toLowerCase()}"]`).click();
        }
        answerInput.focus();
        autocomplete.update();
        break;
    }
  }

  function flagResponse(event, isInQuestion = false) {
    event.srcElement.disabled = true;
    ui.setUnsavedChanges(true);
    fetch(domain + '/flag', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("code"),
        pwd: storage.get("password"),
        question_id: event.srcElement.parentElement.parentElement.dataset.responseId,
      }),
    })
      .then(q => q.json())
      .then(async () => {
        ui.setUnsavedChanges(false);
        ui.toast("Flagged response for review.", 3000, "success", "bi bi-flag-fill");
        await auth.bulkLoad(["courses", "segments", "questions", "responses"], storage.get("code"), storage.get("password"));
        await storage.idbReady;
        const _cache = (await storage.idbGet('cache')) || storage.get('cache') || {};
        history = (_cache).responses || [];
        isInQuestion ? updateQuestion() : updateHistory();
      })
      .catch((e) => {
        console.error(e);
        ui.view("api-fail");
      });
  }

  function unflagResponse(event, isInQuestion = false) {
    event.srcElement.disabled = true;
    ui.setUnsavedChanges(true);
    fetch(domain + '/unflag', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("code"),
        pwd: storage.get("password"),
        question_id: event.srcElement.parentElement.parentElement.dataset.responseId,
      }),
    })
      .then(q => q.json())
      .then(async () => {
        ui.setUnsavedChanges(false);
        ui.toast("Unflagged response.", 3000, "success", "bi bi-flag-fill");
        await auth.bulkLoad(["courses", "segments", "questions", "responses"], storage.get("code"), storage.get("password"));
        await storage.idbReady;
        const _cache = (await storage.idbGet('cache')) || storage.get('cache') || {};
        history = (_cache).responses || [];
        isInQuestion ? updateQuestion() : updateHistory();
      })
      .catch((e) => {
        console.error(e);
        ui.view("api-fail");
      });
  }

  function reviewLaterResponse(event, isInQuestion = false) {
    event.srcElement.disabled = true;
    ui.setUnsavedChanges(true);
    fetch(domain + '/reviewLater', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("code"),
        pwd: storage.get("password"),
        question_id: event.srcElement.parentElement.parentElement.dataset.responseId,
      }),
    })
      .then(q => q.json())
      .then(async () => {
        ui.setUnsavedChanges(false);
        ui.toast("Marked response to review later.", 3000, "success", "bi bi-bookmark-plus-fill");
        await auth.bulkLoad(["courses", "segments", "questions", "responses"], storage.get("code"), storage.get("password"));
        await storage.idbReady;
        const _cache = (await storage.idbGet('cache')) || storage.get('cache') || {};
        history = (_cache).responses || [];
        isInQuestion ? updateQuestion() : updateHistory();
      })
      .catch((e) => {
        console.error(e);
        ui.view("api-fail");
      });
  }

  function unReviewLaterResponse(event, isInQuestion = false) {
    event.srcElement.disabled = true;
    ui.setUnsavedChanges(true);
    fetch(domain + '/unReviewLater', {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("code"),
        pwd: storage.get("password"),
        question_id: event.srcElement.parentElement.parentElement.dataset.responseId,
      }),
    })
      .then(q => q.json())
      .then(async () => {
        ui.setUnsavedChanges(false);
        ui.toast("Marked response as reviewed.", 3000, "success", "bi bi-bookmark-check-fill");
        await auth.bulkLoad(["courses", "segments", "questions", "responses"], storage.get("code"), storage.get("password"));
        await storage.idbReady;
        const _cache = (await storage.idbGet('cache')) || storage.get('cache') || {};
        history = (_cache).responses || [];
        isInQuestion ? updateQuestion() : updateHistory();
      })
      .catch((e) => {
        console.error(e);
        ui.view("api-fail");
      });
  }

  const answerLabel = document.querySelector(`label[for="answer-input"]`);

  // Select answer mode
  document.getElementById("answer-mode-selector")?.addEventListener("input", (e) => {
    const mode = e.detail;
    answerMode(mode);
    if (mode === "input") {
      answerLabel.setAttribute("for", "answer-input");
    } else if (mode === "math") {
      answerLabel.setAttribute("for", "math-input");
    } else if (mode === "set") {
      answerLabel.setAttribute("for", "set-input");
    } else if (mode === "matrix") {
      answerLabel.setAttribute("for", "matrix");
    }
  });

  // Select attachments view mode
  document.getElementById("attachments-view-mode")?.addEventListener("input", (e) => {
    document.querySelector('.images').classList = `images ${e.detail}`;
  });

  // Select set type
  document.getElementById("set-type-selector")?.addEventListener("input", (e) => {
    const mode = e.detail;
    currentSetType = mode;
  });

  setInputs = document.querySelectorAll('[data-set-input]');

  // Add set input
  if (document.querySelector("[data-add-set-input]")) {
    document.querySelector("[data-add-set-input]").addEventListener("click", addSet);
  }

  function addSet() {
    setInputs = document.querySelectorAll('[data-set-input]');
    highestDataElement = null;
    setInputs.forEach(element => {
      if (highestDataElement === null || parseInt(element.getAttribute('data-set-input'), 10) > parseInt(highestDataElement.getAttribute('data-set-input'), 10)) highestDataElement = element;
    });
    if (highestDataElement !== null) {
      ui.setUnsavedChanges(true);
      var newSetInput = document.createElement('input');
      newSetInput.setAttribute('type', 'text');
      newSetInput.setAttribute('autocomplete', 'off');
      newSetInput.setAttribute('data-set-input', Number(highestDataElement.getAttribute('data-set-input')) + 1);
      const buttonGrid = document.querySelector('[data-answer-mode="set"] .button-grid:has([id="set-input"])');
      if (!buttonGrid) return;
      const insertBeforePosition = buttonGrid.children.length - 2;
      if (insertBeforePosition > 0) {
        buttonGrid.insertBefore(newSetInput, buttonGrid.children[insertBeforePosition]);
      } else {
        buttonGrid.appendChild(newSetInput);
      }
      buttonGrid.style.flexWrap = (setInputs.length > 9) ? 'wrap' : 'nowrap';
      newSetInput.focus();
      document.querySelector("[data-remove-set-input]").disabled = false;
    }
    ui.reloadUnsavedInputs();
  }

  // Remove set input
  if (document.querySelector("[data-remove-set-input]")) {
    document.querySelector("[data-remove-set-input]").addEventListener("click", removeSet);
  }

  function removeSet() {
    setInputs = document.querySelectorAll('[data-set-input]');
    if (setInputs.length > 1) {
      highestDataElement = null;
      setInputs.forEach(element => {
        if (highestDataElement === null || parseInt(element.getAttribute('data-set-input'), 10) > parseInt(highestDataElement.getAttribute('data-set-input'), 10)) highestDataElement = element;
      });
      if (highestDataElement !== null) highestDataElement.remove();
    }
    if (setInputs.length === 2) document.querySelector("[data-remove-set-input]").disabled = true;
    document.querySelector('[data-answer-mode="set"] .button-grid:has([data-set-input])').style.flexWrap = (setInputs.length < 12) ? 'nowrap' : 'wrap';
  }

  function resetSetInput() {
    ui.setButtonSelectValue(document.getElementById("set-type-selector"), "brackets");
    document.querySelector('[data-answer-mode="set"] .button-grid:has([data-set-input])').innerHTML = '<input type="text" autocomplete="off" id="set-input" data-set-input="1" /><button square data-add-set-input tooltip="Add Set Item"><i class="bi bi-plus"></i></button><button square data-remove-set-input disabled tooltip="Remove Set Item"><i class="bi bi-dash"></i></button>';
    if (document.querySelector("[data-add-set-input]")) {
      document.querySelector("[data-add-set-input]").addEventListener("click", addSet);
    }
    if (document.querySelector("[data-remove-set-input]")) {
      document.querySelector("[data-remove-set-input]").addEventListener("click", removeSet);
    }
  }

  // Add matrix column
  if (document.querySelector("[data-add-matrix-column]")) document.querySelector("[data-add-matrix-column]").addEventListener("click", addColumn);

  function addColumn() {
    var rows = [...document.getElementById('matrix').children];
    rows.forEach(row => {
      var newColumn = document.createElement('input');
      newColumn.setAttribute('type', 'text');
      newColumn.setAttribute('autocomplete', 'off');
      newColumn.classList.add('matrix-column');
      newColumn.setAttribute('data-matrix-column', row.children.length + 1);
      row.appendChild(newColumn);
    });
    rows[0].lastElementChild.focus();
    ui.setUnsavedChanges(true);
    var columns = document.querySelectorAll('#matrix [data-matrix-row]:first-child [data-matrix-column]');
    if (columns.length === 10) document.querySelector("[data-add-matrix-column]").disabled = true;
    document.querySelector("[data-remove-matrix-column]").disabled = false;
    ui.reloadUnsavedInputs();
  }

  // Remove matrix column
  if (document.querySelector("[data-remove-matrix-column]")) document.querySelector("[data-remove-matrix-column]").addEventListener("click", removeColumn);

  function removeColumn() {
    var rows = [...document.getElementById('matrix').children];
    rows.forEach(row => {
      var lastColumn = row.lastElementChild;
      if (lastColumn) lastColumn.remove();
    });
    if (rows[0].children.length < 10) document.querySelector("[data-add-matrix-column]").disabled = false;
    if (rows[0].children.length === 1) document.querySelector("[data-remove-matrix-column]").disabled = true;
  }

  // Add matrix row
  if (document.querySelector("[data-add-matrix-row]")) document.querySelector("[data-add-matrix-row]").addEventListener("click", addRow);

  function addRow() {
    var newRow = document.createElement('div');
    newRow.classList.add('row');
    newRow.setAttribute('data-matrix-row', document.querySelectorAll('[data-matrix-row]').length + 1);
    var columns = document.querySelectorAll('[data-matrix-row]:first-child [data-matrix-column]');
    columns.forEach(column => {
      var newColumn = document.createElement('input');
      newColumn.setAttribute('type', 'text');
      newColumn.setAttribute('autocomplete', 'off');
      newColumn.classList.add('matrix-column');
      newColumn.setAttribute('data-matrix-column', column.getAttribute('data-matrix-column'));
      newRow.appendChild(newColumn);
    });
    document.getElementById('matrix').appendChild(newRow);
    newRow.firstElementChild.focus();
    ui.setUnsavedChanges(true);
    var rows = document.querySelectorAll('[data-matrix-row]');
    if (rows.length === 10) document.querySelector("[data-add-matrix-row]").disabled = true;
    document.querySelector("[data-remove-matrix-row]").disabled = false;
    ui.reloadUnsavedInputs();
  }

  // Remove matrix row
  if (document.querySelector("[data-remove-matrix-row]")) document.querySelector("[data-remove-matrix-row]").addEventListener("click", removeRow);

  function removeRow() {
    var rows = document.querySelectorAll('[data-matrix-row]');
    if (rows.length > 1) {
      var lastRow = rows[rows.length - 1];
      lastRow.remove();
      if (rows.length < 10) document.querySelector("[data-add-matrix-row]").disabled = false;
      if (rows.length === 2) document.querySelector("[data-remove-matrix-row]").disabled = true;
    }
  }

  document.getElementById('matrix')?.addEventListener('keydown', event => {
    if (!event.key) return;
    const cell = event.target;
    if (!(cell instanceof HTMLInputElement) || !cell.matches('[data-matrix-column]')) return;
    const rows = [...document.querySelectorAll('#matrix [data-matrix-row]')];
    const rowIndex = rows.indexOf(cell.closest('[data-matrix-row]'));
    const columns = [...rows[rowIndex].querySelectorAll('[data-matrix-column]')];
    const columnIndex = columns.indexOf(cell);
    let nextRow = rowIndex;
    let nextColumn = columnIndex;
    if (event.key === 'ArrowLeft') {
      if ((cell.selectionStart !== cell.selectionEnd) || (cell.selectionStart !== 0)) return;
      nextColumn--;
    } else if (event.key === 'ArrowRight') {
      if ((cell.selectionStart !== cell.selectionEnd) || (cell.selectionEnd !== cell.value.length)) return;
      nextColumn++;
    } else if (event.key === 'ArrowUp') {
      nextRow--;
    } else if (event.key === 'ArrowDown') {
      nextRow++;
    } else {
      return;
    }
    const next = rows[nextRow]?.querySelectorAll('[data-matrix-column]')[nextColumn];
    if (!next) return;
    event.preventDefault();
    next.focus();
    const position = (event.key === 'ArrowLeft') ? next.value.length : ((event.key === 'ArrowRight') ? 0 : Math.min(cell.selectionStart, next.value.length));
    next.setSelectionRange(position, position);
  });

  function getMatrixValues() {
    return [...document.querySelectorAll('#matrix [data-matrix-row]')].map(row =>
      [...row.querySelectorAll('[data-matrix-column]')].map(input => input.value));
  }

  function setMatrixValues(values) {
    const matrix = document.getElementById('matrix');
    matrix.innerHTML = '';
    values.forEach((values, rowIndex) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.matrixRow = rowIndex + 1;
      values.forEach((value, columnIndex) => {
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.className = 'matrix-column';
        input.dataset.matrixColumn = columnIndex + 1;
        input.value = String(value);
        row.appendChild(input);
      });
      matrix.appendChild(row);
    });
    document.querySelector('[data-add-matrix-column]').disabled = values[0].length === 10;
    document.querySelector('[data-remove-matrix-column]').disabled = values[0].length === 1;
    document.querySelector('[data-add-matrix-row]').disabled = values.length === 10;
    document.querySelector('[data-remove-matrix-row]').disabled = values.length === 1;
    matrix.querySelector('[data-matrix-column]')?.focus();
    ui.setUnsavedChanges(true);
    ui.reloadUnsavedInputs();
  }

  document.getElementById('matrix')?.addEventListener('paste', event => {
    if (!(event.target instanceof HTMLInputElement) || !event.target.matches('[data-matrix-column]')) return;
    try {
      const values = JSON.parse(event.clipboardData?.getData('text') || '');
      if (!Array.isArray(values) || !values.length || (values.length > 10) || !values.every(row =>
        Array.isArray(row) && row.length && (row.length <= 10) && (row.length === values[0].length) &&
        row.every(value => ['string', 'number', 'boolean'].includes(typeof value)))) return;
      event.preventDefault();
      setMatrixValues(values);
      ui.toast('Pasted matrix from clipboard.', 3000, "success", "bi bi-copy");
    } catch { }
  });

  document.querySelector('[data-copy-matrix]')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(JSON.stringify(getMatrixValues()));
    ui.toast('Copied matrix to clipboard.', 3000, "success", "bi bi-copy");
  });

  function resetMatrix() {
    var matrix = document.getElementById('matrix');
    matrix.innerHTML = '<div class="row" data-matrix-row="1"><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="1" /><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="2" /></div><div class="row" data-matrix-row="2"><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="1" /><input type="text" autocomplete="off" class="matrix-column" data-matrix-column="2" /></div>';
    document.querySelectorAll('[data-answer-mode="matrix"] .button-grid')[1].innerHTML = '<button square data-add-matrix-column tooltip="Add Matrix Column"><i class="bi bi-arrow-90deg-left rotate-right"></i></button><button square data-remove-matrix-column tooltip="Remove Matrix Column"><i class="bi bi-x"></i></button>';
    document.querySelectorAll('[data-answer-mode="matrix"] .button-grid')[2].innerHTML = '<button square data-add-matrix-row tooltip="Add Matrix Row"><i class="bi bi-arrow-return-left"></i></button><button square data-remove-matrix-row tooltip="Remove Matrix Row"><i class="bi bi-x"></i></button>';
    if (document.querySelector("[data-add-matrix-column]")) document.querySelector("[data-add-matrix-column]").addEventListener("click", addColumn);
    if (document.querySelector("[data-remove-matrix-column]")) document.querySelector("[data-remove-matrix-column]").addEventListener("click", removeColumn);
    if (document.querySelector("[data-add-matrix-row]")) document.querySelector("[data-add-matrix-row]").addEventListener("click", addRow);
    if (document.querySelector("[data-remove-matrix-row]")) document.querySelector("[data-remove-matrix-row]").addEventListener("click", removeRow);
  }

  function toggleLayout() {
    const checker = document.querySelector(".checker");
    if (!checker) return;
    checker.classList.toggle('horizontal');
    storage.set('layout', checker.classList.contains('horizontal') ? 'horizontal' : '');
    auth.syncPush('layout');
  }

  function toggleSegmentCompletion() {
    const checker = document.querySelector(".checker");
    if (!checker) return;
    const segmentCompleted = document.getElementById('segment-completed');
    const segmentsCompleted = document.getElementById('segments-completed');
    if (!segmentCompleted || !segmentsCompleted) return;
    if (segmentCompleted.hasAttribute('hidden') || segmentsCompleted.hasAttribute('hidden')) {
      segmentCompleted.removeAttribute('hidden');
      segmentsCompleted.removeAttribute('hidden');
    } else {
      segmentCompleted.setAttribute('hidden', '');
      segmentsCompleted.setAttribute('hidden', '');
    }
  }

  async function updateNotifications(filteredHistory) {
    var notifications = ui.getNotifications();
    var notificationsToClear = notifications.filter(notification => filteredHistory.find(r => Number(r.question_id) === Number(notification)));
    if (notificationsToClear.length > 0) {
      await clearNotifications(notificationsToClear)
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ checker.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      await ui.setNotifications(notifications.filter(notification => !notificationsToClear.includes(notification)))
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ checker.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
      await updateSegment(null, true)
        .catch(error => {
          if (storage.get("developer")) {
            alert(`Error @ checker.js: ${error.message}`);
          } else {
            ui.reportBugModal(null, String(error.stack));
          }
        });
    }
  }

  async function clearNotifications(notifications) {
    await fetch(domain + '/notifications', {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        usr: storage.get("code"),
        pwd: storage.get("password"),
        question_ids: notifications
      }),
    });
  }

  async function saveBirthday() {
    const birthday = document.getElementById("birthday-input").value;
    const response = await fetch(`${domain}/birthday`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usr: storage.get("code"), pwd: storage.get("password"), birthday }),
    });
    if (!response.ok) throw new Error("Unable to save birthday.");
    ui.view("");
    ui.toast("Birthday saved.", 3000, "success", "bi bi-check-lg");
  }

  document.getElementById("save-birthday-button")?.addEventListener("click", () => {
    saveBirthday().catch(() => ui.view("api-fail"));
  });
} catch (error) {
  if (storage.get("developer")) {
    alert(`Error @ clicker.js: ${error.message}`);
  } else {
    ui.reportBugModal(null, String(error.stack));
  }
  throw error;
};
