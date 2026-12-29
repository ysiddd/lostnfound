export type Profile = {
  title: string;
  category: string;
  label: string;
  colors: string;
  brand: string;
  marks: string;
  material: string;
  condition: string;
  facts: string;
  value: number;
  box: number[];
};
export type Student = {
  id: number;
  name: string;
  grade: string;
  roll: string;
  wing: string;
  language: string;
  phone: string;
  parent: string;
  sample: boolean;
};
export type Item = {
  code: string;
  student: number;
  zone: string;
  views: { photo: string; crop: string; angle: string }[];
  profile: Profile;
  sample: boolean;
};
export const statuses = {
  matched_hold: "Pending",
  unclaimed: "Unclaimed",
  returned: "Returned",
};
export type Found = {
  code: string;
  zone: string;
  created: number;
  photo: string;
  crop: string;
  status: keyof typeof statuses;
  profile: Profile;
  item: string;
  visual: number;
  ocr: number;
  attributes: number;
  context: number;
  score: number;
  explanation: string;
  questions: string[];
  history: { verdict: string; rationale: string; model: string; at: number }[];
  audit: { receipt: string; returned: number; method: string };
  sample: boolean;
  transcript: string;
  finder: string;
};
export type Alert = {
  id: number;
  language: string;
  message: string;
  audio: string;
  models: string;
  recipient: string;
  report: string;
};
export type State = {
  zones: string[];
  students: Student[];
  items: Item[];
  reports: Found[];
  languages: Record<string, string>;
  alerts: Alert[];
  lost: {
    code: string;
    summary: string;
    description: string;
    reporter: string;
    zone: string;
    matches: { code: string }[];
  }[];
  live: boolean;
  configured: boolean;
  model: string;
};
export type Actions = {
  data: State;
  show: (panel: string, key?: string) => void;
  go: (page: string) => void;
  refresh: () => Promise<void>;
  notify: (msg: string) => void;
  select: (zone: string) => void;
  filterStudent: (id: number) => void;
};
export async function api<T = any>(
  route: string,
  payload?: unknown,
): Promise<T> {
  const res = await fetch(
    "/api/" + route,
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
export const owner = (d: State, i?: Item) =>
  d.students.find((s) => s.id === i?.student);
export const itemFor = (d: State, r?: Found) =>
  d.items.find((i) => i.code === r?.item);
export const percent = (v: number) => Math.round(v * 100) + "%";
export function ago(t: number) {
  const min = Math.floor((Date.now() / 1000 - t) / 60);
  return min < 1
    ? "Just now"
    : min < 60
      ? min + "m ago"
      : min < 1440
        ? Math.floor(min / 60) + "h ago"
        : Math.floor(min / 1440) + "d ago";
}
