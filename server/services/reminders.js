'use strict';
/**
 * Day-before reminders: emails (and in-app notifies) every approved volunteer of a published
 * initiative that starts within the next 24 hours. Each registration is reminded once
 * (Registration.reminderSentAt); changing the start time clears it so the new time is reminded.
 *
 * Runs from two places:
 *  - every 30 minutes inside the server while it is awake, and
 *  - GET/POST /api/cron/reminders?key=CRON_SECRET from an outside scheduler (cron-job.org),
 *    which also wakes the server on Render's free plan.
 */
const Initiative = require('../models/Initiative');
const Registration = require('../models/Registration');
const { notify } = require('./notify');
const { initiativeDetails, when } = require('./initiativeEmail');
const { isDbReady } = require('../config/db');

const WINDOW_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = 30 * 60 * 1000;
let running = false;

const manilaDate = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

/** 'today' or 'tomorrow' for a start time within the next 24 hours, by the calendar in Manila */
function dayWord(startAt, now) {
  return manilaDate(startAt) === manilaDate(now) ? 'today' : 'tomorrow';
}

async function sendDayBeforeReminders(now = new Date()) {
  if (running || !isDbReady()) return { initiatives: 0, reminded: 0, skipped: true };
  running = true;
  try {
    const initiatives = await Initiative.find({
      status: 'published',
      deletedAt: null,
      startAt: { $gt: now, $lte: new Date(now.getTime() + WINDOW_MS) },
    });

    let reminded = 0;
    for (const initiative of initiatives) {
      const regs = await Registration.find({ initiative: initiative._id, status: 'approved', reminderSentAt: null }).select('_id user').lean();
      const users = [];
      for (const reg of regs) {
        // Claim the registration first so two runs at once never send twice
        const claimed = await Registration.updateOne({ _id: reg._id, reminderSentAt: null }, { $set: { reminderSentAt: now } });
        if (claimed.modifiedCount) users.push(reg.user);
      }
      if (!users.length) continue;

      const checklist = (initiative.checklist || []).filter(Boolean);
      const hostNotes = (initiative.reminders || []).filter(Boolean);
      const extra = [
        checklist.length ? `What to bring:\n${checklist.map((c) => `• ${c}`).join('\n')}` : '',
        hostNotes.length ? `Notes from the host:\n${hostNotes.map((c) => `• ${c}`).join('\n')}` : '',
      ].filter(Boolean).join('\n\n');

      const day = dayWord(initiative.startAt, now);
      await notify(users, {
        type: 'initiative_reminder',
        title: `${day === 'tomorrow' ? 'Tomorrow' : 'Today'}: ${initiative.title}`,
        message: `This is a reminder that an initiative you're confirmed for starts ${when(initiative)}.${extra ? `\n\n${extra}` : ''}`,
        resource: { kind: 'initiative', id: initiative._id },
        link: `/initiative.html?id=${initiative._id}`,
        emailLayout: {
          eyebrow: 'Reminder',
          intro: `Just a reminder that you're confirmed for this initiative ${day}. Thank you for volunteering!${extra ? `\n\n${extra}` : ''}`,
          title: 'See you',
          accent: day,
          details: initiativeDetails(initiative),
          cta: 'View initiative',
          note: "If you can no longer attend, please cancel from the initiative page so the host can plan and someone else can take your slot.",
        },
      });
      reminded += users.length;
    }
    if (reminded) console.log(`[reminders] Sent ${reminded} day-before reminder(s) for ${initiatives.length} initiative(s)`);
    return { initiatives: initiatives.length, reminded };
  } finally {
    running = false;
  }
}

function startReminderLoop() {
  const run = () => sendDayBeforeReminders().catch((err) => console.error(`[reminders] Run failed: ${err.message}`));
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, INTERVAL_MS).unref();
}

module.exports = { sendDayBeforeReminders, startReminderLoop };
