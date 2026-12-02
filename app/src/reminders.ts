// Trip reminders in the phone's own calendar: they ring with no signal and need no server.
// A calendar file (iPhone, Samsung and most calendar apps) and a Google Calendar link for the departure.
import { t } from './i18n';
import { isoOff } from './engine/format';

export interface ReminderTrip { name: string; dest: string; startDate: string; days: number; remote: boolean; follow?: string }
interface Ev { day: string; at: string; mins: number; title: string; note: string }

const stamp = (day: string, at: string) => day.replace(/-/g, '') + 'T' + at.replace(':', '') + '00';
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');

export function reminderEvents(x: ReminderTrip): Ev[] {
  const ev: Ev[] = [];
  if (x.remote) ev.push({ day: isoOff(x.startDate, -3), at: '19:00', mins: 15, title: t('{place} in 3 days: check the roads', { place: x.dest }), note: t('Check road alerts and the weather in SafarCo, and download the offline map.') });
  ev.push({ day: isoOff(x.startDate, -1), at: '20:00', mins: 15, title: t('Leaving for {place} tomorrow', { place: x.dest }), note: t('Fill the tank, charge phones and power banks, and pack CNICs. Open SafarCo once so the trip is saved for no signal.') });
  for (let i = 0; i < x.days; i++) ev.push({ day: isoOff(x.startDate, i), at: '19:30', mins: 10, title: i === x.days - 1 ? t('Home safely? Tell your family') : t('Arrived safely? Tell your family'), note: x.follow ? t('Check in from SafarCo: your family page is {link}', { link: x.follow }) : t('Check in from SafarCo’s Today screen.') });
  return ev;
}

/** The calendar file: one event per reminder, each with an alert at its time. */
export function reminderIcs(x: ReminderTrip) {
  const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const body = reminderEvents(x).flatMap((e, i) => {
    const end = new Date(`${e.day}T${e.at}:00`); end.setMinutes(end.getMinutes() + e.mins);
    const endAt = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
    return ['BEGIN:VEVENT', `UID:safarco-${x.startDate}-${i}@safarco.pk`, `DTSTAMP:${now}`, `DTSTART:${stamp(e.day, e.at)}`, `DTEND:${stamp(e.day, endAt)}`,
      `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.note)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SafarCo//Trip reminders//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(x.name)}`, ...body, 'END:VCALENDAR'].join('\r\n');
}

/** Google Calendar: the departure reminder, in one tap (Android phones open the Calendar app). */
export function googleCalUrl(x: ReminderTrip) {
  const e = reminderEvents(x).find(v => v.day === isoOff(x.startDate, -1))!;
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${stamp(e.day, e.at)}/${stamp(e.day, '20:15')}`, details: e.note, ctz: 'Asia/Karachi' });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function downloadIcs(x: ReminderTrip) {
  const url = URL.createObjectURL(new Blob([reminderIcs(x)], { type: 'text/calendar' })), a = document.createElement('a');
  a.href = url; a.download = 'safarco-reminders.ics'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
