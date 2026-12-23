import {defineCalendarPart} from '../calendar.ts';
import {calendar} from '../../bands/calendar.ts';

export const calendarPart = /* @__PURE__ */ defineCalendarPart<ReturnType<typeof calendar>>(calendar);
