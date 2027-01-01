import listings from "../data/hitcon-zeroday.json";

export const archivePath = "/archives/hitcon-zeroday/";
export const reports = listings
    .filter(({ reporter, id }) => reporter === "hw49" && /^ZD-\d{4}-\d{5}$/.test(id))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
