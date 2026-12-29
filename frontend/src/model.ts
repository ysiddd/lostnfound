export let wid = "";
export function useSpace(id: string) {
  wid = id;
}
export const root = () => "/api/w/" + wid + "/";
export const media = (id: string) => root() + "media/" + id;
export type Row = Record<string, any>;
export const date = (n: number) =>
  new Date(n * 1000).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
export const languages: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
  kn: "Kannada",
  ta: "Tamil",
  te: "Telugu",
  bn: "Bengali",
  gu: "Gujarati",
  ml: "Malayalam",
  pa: "Punjabi",
  od: "Odia",
};
export const presets: Record<string, string[]> = {
  School: [
    "Full school",
    "Student",
    "Classes / Sections",
    "Campus areas",
    "Parent",
    "Main Office,Library,Canteen,Playground,Hallway,Bus Area",
  ],
  Classroom: [
    "Single classroom",
    "Student",
    "Groups / Tables",
    "Classroom spots",
    "Guardian",
    "Teacher Desk,Reading Corner,Cubbies,Locker Row,Art Shelf",
  ],
  Family: [
    "Homeschool & family",
    "Child",
    "Subjects / Bins",
    "Rooms / Shelves",
    "Family contact",
    "Study Desk,Living Room,Backpack Hook,Kitchen,Car,Playroom",
  ],
  Club: [
    "Library, club or academy",
    "Member",
    "Cohorts",
    "Zones",
    "Contact",
    "Front Desk,Reading Zone,Storage Rack,Activity Room",
  ],
};
export function defaults(preset: string): Row {
  const [label, person, group, place, contact, loc] = presets[preset];
  return {
    name: "",
    preset,
    person,
    group,
    place,
    contact,
    locations: loc.split(","),
    categories: [
      "Bottles",
      "Bags",
      "Containers",
      "Books",
      "Clothing",
      "Accessories",
      "Electronics",
      "Other",
    ],
    bins: ["Shelf A", "Box B"],
    archived: {},
    term: "",
    color: "#265944",
    currency: "₹",
    language: "en",
    days: 14,
  };
}
export async function api<T = any>(
  route: string,
  payload?: unknown,
): Promise<T> {
  const res = await fetch(
    route.startsWith("/") ? "/api" + route : root() + route,
    payload === undefined
      ? {}
      : {
          method: "POST",
          ...(payload instanceof FormData
            ? { body: payload }
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              }),
        },
  );
  if (res.status === 401) window.location.reload();
  const body = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      typeof body.detail === "string"
        ? body.detail
        : "Check the required fields and try again.",
    );
  return body;
}
export async function upload(file: File, route = "photo") {
  const form = new FormData();
  form.append("file", file);
  return api(route, form);
}
