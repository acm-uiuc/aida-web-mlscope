export const discord = "https://acm.gg/aida_discord";
export const instagram = process.env.NEXT_PUBLIC_INSTAGRAM_URL;

export function publicPath(path) {
  return (process.env.NEXT_PUBLIC_BASE_PATH || "") + path;
}
