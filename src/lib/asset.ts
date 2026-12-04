// Prefixes public asset paths with the deployment basePath (GitHub Pages:
// /Dhara). In dev / non-export mode NEXT_PUBLIC_BASE_PATH is "" and the path
// is returned unchanged.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const asset = (path: string): string => /^https?:\/\//i.test(path)?path:`${BASE_PATH}${path}`;
