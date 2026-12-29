export const host = import.meta.env.VITE_API_URL || "";
export const params = new URLSearchParams(location.search);
export let wid = params.get("workspace") || sessionStorage.room || "";
export function useSpace(id: string) {
  wid = id;
}
export const root = () => host + "/api/w/" + wid + "/";
export function saveSession(data: Row) {
  sessionStorage.room = data.w;
  sessionStorage.access = data.token;
  useSpace(data.w);
}
export function forget() {
  sessionStorage.removeItem("access");
  sessionStorage.removeItem("room");
  window.location.assign(location.pathname);
}
export function entry() {
  return location.origin + location.pathname + "?workspace=" + wid;
}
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

    language: "en",
    days: 14,
  };
}

export async function request(route: string, payload?: unknown) {
  const body = payload instanceof FormData ? payload : JSON.stringify(payload);
  const headers = new Headers();
  if (body && typeof body === "string")
    headers.set("Content-Type", "application/json");
  if (sessionStorage.access && sessionStorage.room === wid)
    headers.set("Authorization", sessionStorage.access);
  const res = await fetch(
    route.startsWith("/") ? host + "/api" + route : root() + route,
    { method: payload === undefined ? "GET" : "POST", body, headers },
  );
  if (res.status === 401) forget();
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => ({}))).detail || "Please try again.",
    );
  return res;
}
export async function api<T = any>(
  route: string,
  payload?: unknown,
): Promise<T> {
  return (await request(route, payload)).json();
}
export function download(data: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function upload(file: File, route = "photo") {
  const form = new FormData();
  if (route === "photo") {
    const img = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1100 / Math.max(img.width, img.height));
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Try another photo."))),
        "image/jpeg",
        0.79,
      ),
    );
    form.append("file", blob, "item.jpg");
  } else form.append("file", file);
  return api(route, form);
}
