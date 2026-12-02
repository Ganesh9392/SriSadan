export function appHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} | SRI SADAN – Stays & Living` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | SRI SADAN – Stays & Living` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}