export type RecipeDifficulty = "easy" | "medium" | "hard";

export function formatDifficulty(difficulty?: string | null): string {
  switch (difficulty?.toLowerCase()) {
    case "easy":
      return "Snadné";
    case "medium":
      return "Střední";
    case "hard":
      return "Náročné";
    default:
      return "Střední";
  }
}

export function recipeMatchesSearch(recipe: any, searchQuery: string): boolean {
  if (!searchQuery.trim()) return true;
  const q = searchQuery.toLowerCase();
  return (
    recipe.title?.toLowerCase().includes(q) ||
    recipe.description?.toLowerCase().includes(q) ||
    JSON.stringify(recipe.ingredients)?.toLowerCase().includes(q)
  );
}

export function parseIngredientsText(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const sections: any[] = [];
  let currentSection = { section: "Suroviny", items: [] as any[] };

  for (const line of lines) {
    if (line.startsWith("[") && line.endsWith("]")) {
      if (currentSection.items.length > 0 || currentSection.section !== "Suroviny") {
        sections.push(currentSection);
      }
      currentSection = { section: line.slice(1, -1).trim(), items: [] };
      continue;
    }
    if (line.endsWith(":")) {
      if (currentSection.items.length > 0 || currentSection.section !== "Suroviny") {
        sections.push(currentSection);
      }
      currentSection = { section: line.slice(0, -1).trim(), items: [] };
      continue;
    }

    const match = line.match(/^([\d.,/]+)?\s*([a-zA-ŽšŠčČřŘďĎťŤňŇěĚáÁéÉíÍóÓúÚůŮýÝ]+)?\s+(.+)$/);
    if (match) {
      const amountStr = match[1];
      const unit = match[2];
      const name = match[3];

      let amount = amountStr ? parseFloat(amountStr.replace(",", ".")) : null;
      if (isNaN(amount as number)) amount = null;

      const isOptional =
        name.toLowerCase().includes("(volitelné)") || name.toLowerCase().includes("volitelné");
      const cleanName = name.replace(/\(volitelné\)/gi, "").trim();

      currentSection.items.push({
        name: cleanName,
        amount,
        unit: unit || null,
        is_optional: isOptional,
      });
    } else {
      const isOptional =
        line.toLowerCase().includes("(volitelné)") || line.toLowerCase().includes("volitelné");
      const cleanName = line.replace(/\(volitelné\)/gi, "").trim();
      currentSection.items.push({
        name: cleanName,
        amount: null,
        unit: null,
        is_optional: isOptional,
      });
    }
  }

  if (currentSection.items.length > 0 || sections.length === 0) {
    sections.push(currentSection);
  }

  return sections;
}

export function formatIngredientsToText(ingredients: any[]) {
  if (!ingredients || !Array.isArray(ingredients)) return "";
  return ingredients
    .map((section) => {
      if (!section) return "";
      const header = section.section ? `[${section.section}]\n` : "";
      const items =
        section.items
          ?.map((item: any) => {
            if (!item) return "";
            const amount = item.amount ? `${item.amount} ` : "";
            const unit = item.unit ? `${item.unit} ` : "";
            const optional = item.is_optional ? " (volitelné)" : "";
            return `${amount}${unit}${item.name || ""}${optional}`;
          })
          .filter(Boolean)
          .join("\n") || "";
      return `${header}${items}`;
    })
    .filter(Boolean)
    .join("\n\n");
}

export function parseInstructionsText(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.map((line, idx) => {
    const cleanText = line.replace(/^\d+[\s.)-]+\s*/, "");
    return {
      step: idx + 1,
      text: cleanText,
      duration_seconds: null,
    };
  });
}

export function formatInstructionsToText(instructions: any[]) {
  if (!instructions || !Array.isArray(instructions)) return "";
  return instructions
    .map((inst, idx) => {
      if (!inst) return "";
      return `${idx + 1}. ${inst.text || ""}`;
    })
    .filter(Boolean)
    .join("\n");
}

export function buildRecipeSearchText(recipe: any): string {
  const parts: string[] = [];

  if (recipe.title) parts.push(recipe.title);
  if (recipe.description) parts.push(recipe.description);
  if (Array.isArray(recipe.categories)) {
    parts.push(...recipe.categories);
  }

  if (recipe.difficulty) {
    parts.push(recipe.difficulty);
  }

  if (Array.isArray(recipe.ingredients)) {
    for (const section of recipe.ingredients) {
      if (section?.section) parts.push(section.section);
      for (const item of section?.items || []) {
        if (item?.name) {
          const amount = item.amount != null ? `${item.amount}` : "";
          const unit = item.unit ? `${item.unit}` : "";
          parts.push([amount, unit, item.name].filter(Boolean).join(" "));
        }
      }
    }
  }

  return parts.filter(Boolean).join("\n").slice(0, 8000);
}
