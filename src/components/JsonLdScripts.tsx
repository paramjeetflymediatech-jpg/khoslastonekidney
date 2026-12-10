import type { PageData } from "@/types/site";

interface JsonLdScriptsProps {
  schemas: PageData["seo"]["json_ld"];
}

export function JsonLdScripts({ schemas }: JsonLdScriptsProps) {
  if (!schemas || schemas.length === 0) return null;

  return (
    <>
      {schemas.map((schema, index) => {
        if (!schema || typeof schema !== "object") return null;
        if ("_raw" in schema && typeof schema._raw === "string") {
          return (
            <script
              key={`ld-raw-${index}`}
              data-khosla-head="1"
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: schema._raw }}
            />
          );
        }
        return (
          <script
            key={`ld-${index}`}
            data-khosla-head="1"
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
          />
        );
      })}
    </>
  );
}
