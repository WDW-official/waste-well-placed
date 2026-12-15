const london = "Europe/London";

export function londonDate(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: london });
}

// All windows follow the day's UK clock change, so noon gives their offset.
export function slotsForDate(day: string, capacity = 3) {
  const noon = new Date(`${day}T12:00:00Z`);
  const offsetHours = Number(
    noon.toLocaleTimeString("en-GB", {
      timeZone: london,
      hour: "2-digit",
      hourCycle: "h23",
    }),
  ) - 12;
  return [9, 11, 13, 15].map((hour) => {
    const start = new Date(noon);
    start.setUTCHours(hour - offsetHours, 0, 0, 0);
    return { start, end: new Date(start.getTime() + 7200000), capacity };
  });
}

export function collectionSlots(now = new Date(), days = 14, capacity = 3) {
  const date = new Date(`${londonDate(now)}T12:00:00Z`);
  return Array.from({ length: days }, () => {
    date.setUTCDate(date.getUTCDate() + 1);
    return slotsForDate(date.toISOString().slice(0, 10), capacity);
  }).flat();
}
