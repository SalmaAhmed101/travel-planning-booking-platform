export class TimeUtil {

// Formats a given date according to an IANA time zone (e.g., 'America/New_York', 'Europe/London')
  static formatInTimeZone(date: Date, timeZone: string, locale: string = 'en-US'): string {
    try {
      return new Intl.DateTimeFormat(locale, {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(date);
    } catch {
      return date.toISOString();
    }
  }

  
// Calculates time offset string (e.g. "+02:00") for a given time zone
   
  static getTimeZoneOffset(timeZone: string, date: Date = new Date()): string {
    try {
      const formatted = new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'longOffset',
      }).format(date);
      const match = formatted.match(/GMT([+-]\d{2}:\d{2})/);
      return match ? match[1] : '+00:00';
    } catch {
      return '+00:00';
    }
  }
}