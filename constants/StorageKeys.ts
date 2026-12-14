// Centralized keys for Expo SQLite KV storage
// Keep keys stable to preserve user data across updates

export const ALWAYS_DARK_KEY = 'alwaysDark';
export const USER_ROLE_KEY = 'userRole';
export const ACCEPTED_TERMS_KEY = 'acceptedTerms';
export const SCHEDULE_COURSE_KEY = 'scheduleCourse';
export const SCHEDULE_COURSE_HISTORY_KEY = 'scheduleCourseHistory';
export const LAST_TAB_KEY = 'lastTab';
// When the last tab is the schedule, remember which sub-tab was active
export const LAST_SCHEDULE_SUBTAB_KEY = 'lastScheduleSubtab';
// Hide the CodeCompanion promo permanently after the user dismisses it once
export const CODE_COMPANION_PROMO_DISMISSED_KEY = 'codeCompanionPromoDismissed';
// Cached block plan per course; suffixed with the course code
export const BLOCK_PLAN_CACHE_KEY_PREFIX = 'blockPlanCache:';
