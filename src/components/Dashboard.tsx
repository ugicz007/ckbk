"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { APP_VERSION, BUILD_ID } from "@/lib/version";
import {
  formatDifficulty,
  formatIngredientsToText,
  formatInstructionsToText,
  parseIngredientsText,
  parseInstructionsText,
  recipeMatchesSearch,
} from "@/lib/recipe-text";
import { 
  Camera, 
  Link as LinkIcon, 
  Search, 
  Plus, 
  Sparkles, 
  Loader2, 
  LogOut, 
  FileText, 
  ChevronRight, 
  UtensilsCrossed, 
  Clock, 
  Gauge, 
  User, 
  Users, 
  X,
  Check,
  Calculator,
  Send,
  Sun,
  Moon
} from "lucide-react";

interface DashboardProps {
  initialRecipes: any[];
  user: any;
}

export default function Dashboard({ initialRecipes, user }: DashboardProps) {
  const router = useRouter();
  const [recipes, setRecipes] = useState<any[]>(initialRecipes);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // On mount, read from localStorage or system preferences
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    if (savedTheme) {
      setTheme(savedTheme);
      if (savedTheme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    } else {
      const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const initialTheme = systemPrefersDark ? "dark" : "light";
      setTheme(initialTheme);
      if (initialTheme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    if (nextTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };
  
  // Search and filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [semanticIds, setSemanticIds] = useState<string[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedOcrModel, setSelectedOcrModel] = useState("@cf/meta/llama-4-scout-17b-16e-instruct");
  const [selectedDashboardChatModel, setSelectedDashboardChatModel] = useState("@cf/meta/llama-3.1-70b-instruct");
  const [selectedImportModel, setSelectedImportModel] = useState("@cf/meta/llama-4-scout-17b-16e-instruct");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [urlLoading, setUrlLoading] = useState(false);
  const [dashboardChatInput, setDashboardChatInput] = useState("");
  const [dashboardChatMessages, setDashboardChatMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([
    { role: "assistant", text: "Ahoj! Jsem tvůj AI kuchařský pomocník. Napiš mi, co bys chtěl dnes uvařit nebo z jakých surovin chceš vařit, a společně to doladíme!" }
  ]);
  const [dashboardChatLoading, setDashboardChatLoading] = useState(false);
  const [savingLoading, setSavingLoading] = useState(false);

  // Input states
  const [importUrl, setImportUrl] = useState("");
  const [instagramText, setInstagramText] = useState("");
  
  // UI Panels / Modals
  const [showUrlImportModal, setShowUrlImportModal] = useState(false);
  const [showInstagramTextModal, setShowInstagramTextModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [reviewRecipe, setReviewRecipe] = useState<any | null>(null); // Recipe currently being reviewed/edited
  const [ingredientsText, setIngredientsText] = useState("");
  const [instructionsText, setInstructionsText] = useState("");

  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [selectedChatModel, setSelectedChatModel] = useState("@cf/meta/llama-3.1-70b-instruct");
  const [macrosLoading, setMacrosLoading] = useState(false);

  useEffect(() => {
    if (reviewRecipe) {
      setChatMessages([
        { role: "assistant", text: "Ahoj! Jsem tvůj AI kuchařský pomocník. Můžeme upravit suroviny, postup, porce nebo cokoliv jiného. Co bys chtěl změnit?" }
      ]);
      setChatInput("");
    } else {
      setChatMessages([]);
    }
  }, [reviewRecipe]);

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading || !reviewRecipe) return;

    const userText = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", text: userText }]);
    setChatLoading(true);
    setErrorMsg(null);

    try {
      const parsedRecipe = {
        ...reviewRecipe,
        ingredients: parseIngredientsText(ingredientsText),
        instructions: parseInstructionsText(instructionsText),
      };

      const res = await fetch("/api/recipes/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: userText,
          existingRecipe: parsedRecipe,
          model: selectedChatModel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Chyba při komunikaci s asistentem.");
      }

      setReviewRecipe(data.recipe);
      setIngredientsText(formatIngredientsToText(data.recipe.ingredients));
      setInstructionsText(formatInstructionsToText(data.recipe.instructions));
      setChatMessages((prev) => [...prev, { role: "assistant", text: `Recept byl úspěšně upraven na základě požadavku: "${userText}".` }]);
    } catch (err: any) {
      console.error(err);
      setChatMessages((prev) => [...prev, { role: "assistant", text: `Chyba: ${err.message || "Nepodařilo se upravit recept."}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleUpdateMacros = async () => {
    if (macrosLoading || !reviewRecipe) return;

    setMacrosLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const parsedRecipe = {
        ...reviewRecipe,
        ingredients: parseIngredientsText(ingredientsText),
        instructions: parseInstructionsText(instructionsText),
      };

      const res = await fetch("/api/recipes/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Přepočítej makra (kalorie v kcal, bílkoviny, sacharidy, cukry a tuky v gramech na 1 porci) na základě aktuálního seznamu surovin. Ostatní pole jako název, popis, suroviny a postup ponech beze změny a vrať v nezměněné podobě.",
          existingRecipe: parsedRecipe,
          model: selectedChatModel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Chyba při přepočtu maker.");
      }

      setReviewRecipe(data.recipe);
      setSuccessMsg("Nutriční hodnoty byly úspěšně přepočítány!");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Nepodařilo se přepočítat makra.");
    } finally {
      setMacrosLoading(false);
    }
  };

  // Messages
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/recipes/reindex", { method: "POST" }).catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSemanticIds(null);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/recipes/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (res.ok && Array.isArray(data.ids)) {
          setSemanticIds(data.ids);
        } else {
          setSemanticIds(null);
        }
      } catch {
        setSemanticIds(null);
      } finally {
        setSearchLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Log Out
  const handleSignOut = async () => {
    const response = await fetch("/auth/sign-out", { method: "POST" });
    if (response.ok) {
      router.refresh();
      router.push("/login");
    }
  };

  // Categories extraction
  const allCategories = useMemo(() => {
    const categoriesSet = new Set<string>();
    recipes.forEach((r) => {
      if (Array.isArray(r.categories)) {
        r.categories.forEach((cat: string) => categoriesSet.add(cat));
      }
    });
    return ["all", ...Array.from(categoriesSet)];
  }, [recipes]);

  // Filtered recipes
  const filteredRecipes = useMemo(() => {
    const matchesCategory = (r: any) =>
      selectedCategory === "all" ||
      (Array.isArray(r.categories) && r.categories.includes(selectedCategory));

    const q = searchQuery.trim();

    if (q.length >= 2 && semanticIds && semanticIds.length > 0) {
      const byId = new Map(recipes.map((r) => [r.id, r]));
      const semanticMatches = semanticIds
        .map((id) => byId.get(id))
        .filter((r): r is any => !!r && matchesCategory(r));

      const semanticIdSet = new Set(semanticIds);
      const textMatches = recipes.filter(
        (r) =>
          !semanticIdSet.has(r.id) &&
          recipeMatchesSearch(r, q) &&
          matchesCategory(r)
      );

      return [...semanticMatches, ...textMatches];
    }

    return recipes.filter(
      (r) => (!q || recipeMatchesSearch(r, q)) && matchesCategory(r)
    );
  }, [recipes, searchQuery, semanticIds, selectedCategory]);

  // File OCR upload
  const handleOcrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", user.id);
    formData.append("model", selectedOcrModel);

    try {
      const res = await fetch("/api/recipes/ocr", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Chyba při čtení receptu z fotky.");
      }

      setReviewRecipe(data.recipe);
      setIngredientsText(formatIngredientsToText(data.recipe.ingredients));
      setInstructionsText(formatInstructionsToText(data.recipe.instructions));
      setSuccessMsg("Recept byl úspěšně vyčten! Prohlédněte si ho a uložte.");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Nepodařilo se zpracovat obrázek.");
    } finally {
      setOcrLoading(false);
      // Clear file input
      e.target.value = "";
    }
  };

  // URL Import
  const handleUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl) return;

    setUrlLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/recipes/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl, model: selectedImportModel }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.error === "instagram_blocked") {
          setShowInstagramTextModal(true);
          setShowUrlImportModal(false);
          return;
        }
        throw new Error(data.message || data.error || "Chyba při stahování receptu.");
      }

      setReviewRecipe(data.recipe);
      setIngredientsText(formatIngredientsToText(data.recipe.ingredients));
      setInstructionsText(formatInstructionsToText(data.recipe.instructions));
      setShowUrlImportModal(false);
      setImportUrl("");
      setSuccessMsg("Recept byl úspěšně stažen! Prohlédněte si ho a uložte.");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Nepodařilo se importovat recept z URL.");
    } finally {
      setUrlLoading(false);
    }
  };

  // Instagram/Text Manual copy import
  const handleTextImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instagramText) return;

    setUrlLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/recipes/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl || null, rawText: instagramText, model: selectedImportModel }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Chyba při analýze textu.");
      }

      setReviewRecipe(data.recipe);
      setIngredientsText(formatIngredientsToText(data.recipe.ingredients));
      setInstructionsText(formatInstructionsToText(data.recipe.instructions));
      setShowInstagramTextModal(false);
      setInstagramText("");
      setImportUrl("");
      setSuccessMsg("Recept byl úspěšně vytažen z textu! Prohlédněte si ho a uložte.");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Nepodařilo se zpracovat text.");
    } finally {
      setUrlLoading(false);
    }
  };

  // AI Assistant Chat Suggestion Handler
  const handleDashboardChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashboardChatInput.trim() || dashboardChatLoading) return;

    const userText = dashboardChatInput.trim();
    setDashboardChatInput("");
    
    const updatedMessages = [...dashboardChatMessages, { role: "user" as const, text: userText }];
    setDashboardChatMessages(updatedMessages);
    setDashboardChatLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const formattedHistory = updatedMessages.map((m) => ({
        role: m.role,
        content: m.text,
      }));

      const res = await fetch("/api/recipes/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: userText,
          messages: formattedHistory,
          model: selectedDashboardChatModel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Chyba při komunikaci s pomocníkem.");
      }

      if (data.recipe) {
        setReviewRecipe(data.recipe);
        setIngredientsText(formatIngredientsToText(data.recipe.ingredients));
        setInstructionsText(formatInstructionsToText(data.recipe.instructions));
        setSuccessMsg("AI úspěšně vygenerovala recept! Zkontrolujte ho a uložte.");
        
        setDashboardChatMessages((prev) => [
          ...prev,
          { role: "assistant", text: `Super! Vygeneroval jsem recept: "${data.recipe.title}". Otevřel jsem náhledové okno, kde ho můžeš zkontrolovat a uložit do kuchařky.` }
        ]);
      } else if (data.message) {
        setDashboardChatMessages((prev) => [
          ...prev,
          { role: "assistant", text: data.message }
        ]);
      }
    } catch (err: any) {
      console.error(err);
      setDashboardChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Chyba: ${err.message || "Nepodařilo se kontaktovat asistenta."}` }
      ]);
    } finally {
      setDashboardChatLoading(false);
    }
  };

  // Save reviewed/edited recipe
  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewRecipe) return;

    setSavingLoading(true);
    setErrorMsg(null);

    try {
      const parsedRecipe = {
        ...reviewRecipe,
        ingredients: parseIngredientsText(ingredientsText),
        instructions: parseInstructionsText(instructionsText),
      };

      const res = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedRecipe),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Uložení receptu selhalo.");
      }

      setRecipes((prev) => [data.recipe, ...prev]);
      setReviewRecipe(null);
      setSuccessMsg("Recept byl úspěšně uložen do kuchařky!");
      router.refresh();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Nepodařilo se uložit recept.");
    } finally {
      setSavingLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-neutral-50 dark:bg-neutral-950 font-sans min-h-screen text-neutral-800 dark:text-neutral-200">
      
      {/* Premium Header */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border-b border-neutral-100 dark:border-neutral-800 py-4 px-6 md:px-12 flex justify-between items-center transition-colors">
        <div className="flex items-baseline gap-2">
          <Link href="/" className="text-2xl font-extrabold tracking-tighter text-neutral-900 dark:text-white flex items-center gap-1.5">
            ckbk<span className="text-emerald-500 font-light">.</span>
          </Link>
          <span className="text-[9px] font-mono text-neutral-400 dark:text-neutral-500 bg-neutral-50 dark:bg-neutral-950 px-1.5 py-0.5 rounded border border-neutral-100 dark:border-neutral-800">
            v{APP_VERSION} ({BUILD_ID})
          </span>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
            <User className="w-3.5 h-3.5" />
            <span>{user.email}</span>
          </div>
          <button
            onClick={toggleTheme}
            className="flex items-center justify-center p-2 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition-all cursor-pointer"
            title={theme === "light" ? "Přepnout na tmavý režim" : "Přepnout na světlý režim"}
          >
            {theme === "light" ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
          </button>
          <button
            onClick={handleSignOut}
            className="flex items-center justify-center p-2 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition-all cursor-pointer"
            title="Odhlásit se"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 md:px-12 flex flex-col gap-10">
        
        {/* Status Alerts */}
        {errorMsg && (
          <div className="relative p-4 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-2xl text-sm font-medium border border-rose-100 dark:border-rose-900/30 flex justify-between items-center">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="p-1 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/40">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {successMsg && (
          <div className="relative p-4 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-2xl text-sm font-medium border border-emerald-100 dark:border-emerald-900/30 flex justify-between items-center">
            <span>{successMsg}</span>
            <button onClick={() => setSuccessMsg(null)} className="p-1 rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900/40">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* AI & Quick Import Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          
          {/* AI Helper Panel (Left) */}
          <div className="lg:col-span-7 bg-white dark:bg-neutral-900 rounded-3xl p-6 md:p-8 shadow-sm border border-neutral-100 dark:border-neutral-800 flex flex-col h-[420px] justify-between transition-colors">
            {/* Header */}
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800/60 mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-500 animate-pulse-subtle" />
                  <div>
                    <h3 className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white uppercase tracking-wider text-[11px]">AI Kuchařský Pomocník</h3>
                    <p className="text-[10px] text-neutral-400 mt-0.5">Vymyslete recept interaktivní konverzací</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">Model:</span>
                  <select
                    value={selectedDashboardChatModel}
                    onChange={(e) => setSelectedDashboardChatModel(e.target.value)}
                    className="bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2 py-0.5 text-[10px] font-semibold text-neutral-800 dark:text-neutral-200 focus:outline-none cursor-pointer"
                  >
                    <option value="@cf/meta/llama-4-scout-17b-16e-instruct">Llama 4 Scout (MoE)</option>
                    <option value="@cf/meta/llama-3.1-70b-instruct">Llama 3.1 70B</option>
                    <option value="@cf/meta/llama-3.1-8b-instruct">Llama 3.1 8B</option>
                    <option value="@cf/mistral/mistral-7b-instruct-v0.2">Mistral 7B</option>
                    <option value="@cf/qwen/qwen1.5-14b-chat">Qwen 14B</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-1 text-xs text-left">
              {dashboardChatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-emerald-600 text-white rounded-br-none"
                        : "bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-100/50 dark:border-neutral-700/30 rounded-bl-none"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {dashboardChatLoading && (
                <div className="flex justify-start">
                  <div className="bg-neutral-50 dark:bg-neutral-800 border border-neutral-100/50 dark:border-neutral-700/30 rounded-2xl rounded-bl-none px-3.5 py-2.5 shadow-sm flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                    <span className="text-neutral-400 text-[10px]">AI přemýšlí...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Input Form */}
            <form onSubmit={handleDashboardChatSubmit} className="flex items-center gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800/60">
              <input
                type="text"
                required
                value={dashboardChatInput}
                onChange={(e) => setDashboardChatInput(e.target.value)}
                placeholder="Napište suroviny nebo co byste chtěli uvařit..."
                className="flex-1 px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white disabled:opacity-50"
                disabled={dashboardChatLoading}
              />
              <button
                type="submit"
                disabled={dashboardChatLoading || !dashboardChatInput.trim()}
                className="p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Quick Import Tools (Right) */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            
            {/* OCR Capture Tool */}
            <div className="bg-white dark:bg-neutral-900 rounded-3xl p-6 shadow-sm border border-neutral-100 dark:border-neutral-800 hover:border-emerald-500 dark:hover:border-emerald-500 transition-all flex flex-col justify-center items-center text-center relative overflow-hidden group">
              <input
                id="ocr-file-input"
                type="file"
                accept="image/*"
                onChange={handleOcrUpload}
                className="sr-only"
                disabled={ocrLoading}
              />
              
              {/* Clickable Area for Upload */}
              <div 
                onClick={() => !ocrLoading && document.getElementById("ocr-file-input")?.click()}
                className="w-full flex-1 flex flex-col items-center justify-center cursor-pointer"
              >
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform mt-2">
                  {ocrLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
                </div>
                <div className="mb-2 mt-3">
                  <span className="block text-sm font-bold text-neutral-950 dark:text-white">Vyfotit recept</span>
                  <span className="block text-xs text-neutral-400 dark:text-neutral-500 mt-1">OCR tištěného i psaného</span>
                </div>
              </div>
            </div>

            {/* URL Link Import Tool */}
            <button
              onClick={() => setShowUrlImportModal(true)}
              className="bg-white dark:bg-neutral-900 rounded-3xl p-6 shadow-sm border border-neutral-100 dark:border-neutral-800 hover:border-emerald-500 dark:hover:border-emerald-500 transition-all flex flex-col justify-between items-center text-center cursor-pointer group"
            >
              <div className="w-full flex-1 flex flex-col items-center justify-center">
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform mt-2">
                  {urlLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <LinkIcon className="w-6 h-6" />}
                </div>
                <div className="mb-2 mt-3 font-sans">
                  <span className="block text-sm font-bold text-neutral-950 dark:text-white">Import z URL</span>
                  <span className="block text-xs text-neutral-400 dark:text-neutral-500 mt-1">Weby a sociální sítě</span>
                </div>
              </div>
            </button>
          </div>

        </section>

        {/* Recipes Grid */}
        <section className="flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-neutral-950 dark:text-white">Moje recepty</h2>
              <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">Seznam všech vašich a sdílených receptů</p>
            </div>
            
            {/* Search and Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Sémantické vyhledávání (tvaroh, rychlá večeře…)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-10 py-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500 transition-all dark:text-white"
                />
                {searchLoading && (
                  <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500 animate-spin" />
                )}
              </div>

              {/* Add manual button */}
              <button
                onClick={() => setShowManualModal(true)}
                className="flex items-center gap-1.5 px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 rounded-xl text-sm font-semibold transition-all cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Nový</span>
              </button>
            </div>
          </div>

          {/* Categories Tab Bar */}
          {allCategories.length > 2 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-neutral-100 dark:border-neutral-800">
              {allCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-emerald-500 text-white"
                      : "text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                  }`}
                >
                  {cat === "all" ? "Vše" : cat}
                </button>
              ))}
            </div>
          )}

          {/* Recipe List Render */}
          {filteredRecipes.length === 0 ? (
            <div className="bg-white dark:bg-neutral-900 rounded-3xl p-12 text-center border border-neutral-100 dark:border-neutral-800 flex flex-col items-center justify-center gap-3 transition-colors">
              <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-full text-neutral-400">
                <UtensilsCrossed className="w-8 h-8" />
              </div>
              <div className="max-w-xs">
                <p className="text-sm font-bold text-neutral-900 dark:text-white">Žádné recepty nenalezeny</p>
                <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                  Nahrajte fotku receptu, zadejte URL nebo požádejte AI o vytvoření nového.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRecipes.map((recipe) => (
                <Link
                  href={`/recipes/${recipe.id}`}
                  key={recipe.id}
                  className="group bg-white dark:bg-neutral-900 rounded-3xl overflow-hidden shadow-sm border border-neutral-100 dark:border-neutral-800 hover:shadow-md hover:border-neutral-200 dark:hover:border-neutral-700 transition-all flex flex-col h-full"
                >
                  {/* Image banner */}
                  <div className="h-44 bg-neutral-100 dark:bg-neutral-800 relative overflow-hidden flex items-center justify-center">
                    {recipe.media?.cover_image ? (
                      <img
                        src={recipe.media.cover_image}
                        alt={recipe.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <UtensilsCrossed className="w-10 h-10 text-neutral-300 dark:text-neutral-600" />
                    )}
                    {recipe.owner_id !== user.id && (
                      <span className="absolute top-3 right-3 px-2 py-1 bg-black/60 backdrop-blur-md rounded-lg text-[10px] text-white font-medium flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>Sdílený</span>
                      </span>
                    )}
                    
                    {recipe.macros && (recipe.macros.calories !== undefined || recipe.macros.protein !== undefined || recipe.macros.carbs !== undefined || recipe.macros.fat !== undefined || recipe.macros.sugars !== undefined) && (
                      <div className="absolute bottom-3 left-3 bg-black/50 backdrop-blur-sm rounded-xl p-2 text-[10px] text-white font-mono font-semibold flex items-center gap-2 border border-white/10">
                        {recipe.macros.calories !== null && recipe.macros.calories !== undefined && (
                          <div className="flex items-center gap-0.5">
                            <span className="text-emerald-400 font-extrabold">K:</span>
                            <span>{recipe.macros.calories}</span>
                          </div>
                        )}
                        {recipe.macros.protein !== null && recipe.macros.protein !== undefined && (
                          <div className="flex items-center gap-0.5">
                            <span className="text-blue-400 font-extrabold">B:</span>
                            <span>{recipe.macros.protein}</span>
                          </div>
                        )}
                        {recipe.macros.carbs !== null && recipe.macros.carbs !== undefined && (
                          <div className="flex items-center gap-0.5">
                            <span className="text-amber-400 font-extrabold">S:</span>
                            <span>{recipe.macros.carbs}</span>
                          </div>
                        )}
                        {recipe.macros.sugars !== null && recipe.macros.sugars !== undefined && (
                          <div className="flex items-center gap-0.5">
                            <span className="text-purple-400 font-extrabold">C:</span>
                            <span>{recipe.macros.sugars}</span>
                          </div>
                        )}
                        {recipe.macros.fat !== null && recipe.macros.fat !== undefined && (
                          <div className="flex items-center gap-0.5">
                            <span className="text-rose-400 font-extrabold">T:</span>
                            <span>{recipe.macros.fat}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  
                  {/* Content details */}
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="font-bold text-base text-neutral-950 dark:text-white line-clamp-1 group-hover:text-emerald-500 transition-colors">
                        {recipe.title}
                      </h4>
                      {recipe.description && (
                        <p className="text-xs text-neutral-400 dark:text-neutral-500 line-clamp-2 mt-2 leading-relaxed">
                          {recipe.description}
                        </p>
                      )}
                    </div>
                    
                    {/* Metadata strip */}
                    <div className="flex items-center justify-between mt-6 pt-4 border-t border-neutral-50 dark:border-neutral-800 text-[10px] uppercase font-bold tracking-wider text-neutral-400 dark:text-neutral-500">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{recipe.timing?.total_time_minutes || 30} min</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5" />
                        <span>{formatDifficulty(recipe.difficulty)}</span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

      </main>

      {/* URL Import Modal */}
      {showUrlImportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-md w-full p-6 shadow-xl border border-neutral-100 dark:border-neutral-800 transition-all">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Importovat z URL adresy</h3>
              <button onClick={() => setShowUrlImportModal(false)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleUrlImport} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Webová adresa</label>
                <input
                  type="url"
                  autoFocus
                  required
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://recepty.cz/nejlepsi-kolac..."
                  className="w-full px-3 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                />
                <span className="block text-[10px] text-neutral-400 mt-1.5">Funguje pro weby s recepty a blogy.</span>
              </div>
              
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">AI Model pro analýzu</label>
                <select
                  value={selectedImportModel}
                  onChange={(e) => setSelectedImportModel(e.target.value)}
                  className="w-full px-3 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-neutral-800 dark:text-neutral-200 font-semibold cursor-pointer"
                >
                  <option value="@cf/meta/llama-4-scout-17b-16e-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Llama 4 Scout (MoE - Doporučeno)
                  </option>
                  <option value="@cf/meta/llama-3.1-70b-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Llama 3.1 70B (Vysoká kvalita)
                  </option>
                  <option value="@cf/meta/llama-3.1-8b-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Llama 3.1 8B (Rychlý)
                  </option>
                  <option value="@cf/mistral/mistral-7b-instruct-v0.2" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Mistral 7B
                  </option>
                  <option value="@cf/qwen/qwen1.5-14b-chat" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Qwen 14B
                  </option>
                </select>
              </div>

              <button
                type="submit"
                disabled={urlLoading}
                className="w-full flex justify-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all disabled:opacity-50 cursor-pointer"
              >
                {urlLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Stáhnout a analyzovat"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Instagram Copy Text Modal */}
      {showInstagramTextModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-lg w-full p-6 shadow-xl border border-neutral-100 dark:border-neutral-800 transition-all">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Kopírovat text Reelu</h3>
              <button onClick={() => setShowInstagramTextModal(false)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <p className="text-xs text-neutral-400 mb-4 leading-relaxed">
              Instagram blokuje přímý přístup k popiskům ze serveru. Zkopírujte prosím celý popisek Instagram příspěvku (Reelu) a vložte ho níže. AI z něj vytáhne suroviny a kroky.
            </p>

            <form onSubmit={handleTextImport} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Text příspěvku / Reels popisek</label>
                <textarea
                  required
                  autoFocus
                  rows={6}
                  value={instagramText}
                  onChange={(e) => setInstagramText(e.target.value)}
                  placeholder="Vložte sem zkopírovaný text z Instagramu..."
                  className="w-full px-3 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white font-sans"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">AI Model pro analýzu</label>
                <select
                  value={selectedImportModel}
                  onChange={(e) => setSelectedImportModel(e.target.value)}
                  className="w-full px-3 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-neutral-800 dark:text-neutral-200 font-semibold cursor-pointer"
                >
                  <option value="@cf/meta/llama-4-scout-17b-16e-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Llama 4 Scout (MoE - Doporučeno)
                  </option>
                  <option value="@cf/meta/llama-3.1-70b-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Llama 3.1 70B (Vysoká kvalita)
                  </option>
                  <option value="@cf/meta/llama-3.1-8b-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Llama 3.1 8B (Rychlý)
                  </option>
                  <option value="@cf/mistral/mistral-7b-instruct-v0.2" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Mistral 7B
                  </option>
                  <option value="@cf/qwen/qwen1.5-14b-chat" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">
                    Qwen 14B
                  </option>
                </select>
              </div>

              <button
                type="submit"
                disabled={urlLoading}
                className="w-full flex justify-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all disabled:opacity-50 cursor-pointer"
              >
                {urlLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Vytáhnout recept pomocí AI"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Manual / AI Review & Save Form (Full overlay for easy editing) */}
      {reviewRecipe && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 flex items-start justify-center">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-5xl w-full p-6 md:p-8 shadow-xl border border-neutral-100 dark:border-neutral-800 my-8 transition-all">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Zkontrolovat a uložit recept</h3>
                <p className="text-xs text-neutral-400 mt-1">Udělejte požadované úpravy před uložením do své kuchařky.</p>
              </div>
              <button onClick={() => setReviewRecipe(null)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-6">
              
              {/* Re-analyze / Re-generate section */}
              {reviewRecipe.source && (reviewRecipe.source.url || reviewRecipe.source.raw_input_text) && (
                <div className="bg-neutral-50 dark:bg-neutral-800 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                  <div className="text-left">
                    <span className="block text-xs font-bold text-neutral-900 dark:text-white">Nelíbí se vám výsledek?</span>
                    <span className="block text-[10px] text-neutral-400 mt-0.5">Zkuste recept znovu vygenerovat jiným modelem z původního zdroje.</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedImportModel}
                      onChange={(e) => setSelectedImportModel(e.target.value)}
                      className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 focus:outline-none cursor-pointer"
                    >
                      <option value="@cf/meta/llama-4-scout-17b-16e-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">Llama 4 Scout (MoE - Doporučeno)</option>
                      <option value="@cf/meta/llama-3.1-70b-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">Llama 3.1 70B (Vysoká kvalita)</option>
                      <option value="@cf/meta/llama-3.1-8b-instruct" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">Llama 3.1 8B (Rychlý)</option>
                      <option value="@cf/mistral/mistral-7b-instruct-v0.2" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">Mistral 7B</option>
                      <option value="@cf/qwen/qwen1.5-14b-chat" className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100">Qwen 14B</option>
                    </select>
                    <button
                      type="button"
                      disabled={urlLoading}
                      onClick={async () => {
                        setUrlLoading(true);
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        try {
                          const res = await fetch("/api/recipes/import-url", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ 
                              url: reviewRecipe.source.url, 
                              rawText: reviewRecipe.source.raw_input_text, 
                              model: selectedImportModel 
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.message || data.error);
                          setReviewRecipe(data.recipe);
                          setIngredientsText(formatIngredientsToText(data.recipe.ingredients));
                          setInstructionsText(formatInstructionsToText(data.recipe.instructions));
                          setSuccessMsg("Recept byl úspěšně přegenerován novým modelem!");
                        } catch (err: any) {
                          console.error(err);
                          setErrorMsg(err.message || "Přegenerování selhalo.");
                        } finally {
                          setUrlLoading(false);
                        }
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
                    >
                      {urlLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>Přegenerovat</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left Column: Form Editor (lg:col-span-7) */}
                <div className="lg:col-span-7 space-y-6">
                  {/* Title & Description */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Název receptu</label>
                      <input
                        type="text"
                        required
                        value={reviewRecipe.title || ""}
                        onChange={(e) => setReviewRecipe({ ...reviewRecipe, title: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Kategorie (oddělené čárkou)</label>
                      <input
                        type="text"
                        value={reviewRecipe.categories?.join(", ") || ""}
                        onChange={(e) => setReviewRecipe({ 
                          ...reviewRecipe, 
                          categories: e.target.value.split(",").map(c => c.trim()).filter(Boolean) 
                        })}
                        placeholder="sladké, dezerty, zdravé"
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Popis</label>
                    <textarea
                      rows={2}
                      value={reviewRecipe.description || ""}
                      onChange={(e) => setReviewRecipe({ ...reviewRecipe, description: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                    />
                  </div>

                  {/* Servings & Times */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Porce</label>
                      <input
                        type="number"
                        value={reviewRecipe.servings?.default || 4}
                        onChange={(e) => setReviewRecipe({
                          ...reviewRecipe,
                          servings: { ...reviewRecipe.servings, default: parseInt(e.target.value) || 4 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Příprava (min)</label>
                      <input
                        type="number"
                        value={reviewRecipe.timing?.prep_time_minutes || 15}
                        onChange={(e) => setReviewRecipe({
                          ...reviewRecipe,
                          timing: { ...reviewRecipe.timing, prep_time_minutes: parseInt(e.target.value) || 0 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Vaření (min)</label>
                      <input
                        type="number"
                        value={reviewRecipe.timing?.cook_time_minutes || 30}
                        onChange={(e) => setReviewRecipe({
                          ...reviewRecipe,
                          timing: { ...reviewRecipe.timing, cook_time_minutes: parseInt(e.target.value) || 0 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Celkem (min)</label>
                      <input
                        type="number"
                        value={reviewRecipe.timing?.total_time_minutes || 45}
                        onChange={(e) => setReviewRecipe({
                          ...reviewRecipe,
                          timing: { ...reviewRecipe.timing, total_time_minutes: parseInt(e.target.value) || 0 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Macros Editor */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400">Makra a nutriční hodnoty (na 1 porci)</label>
                      <button
                        type="button"
                        disabled={macrosLoading}
                        onClick={handleUpdateMacros}
                        className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {macrosLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-3.5 h-3.5" />}
                        <span>Aktualizovat makra</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-4">
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Kalorie (kcal)</label>
                        <input
                          type="number"
                          value={reviewRecipe.macros?.calories ?? ""}
                          onChange={(e) => setReviewRecipe({
                            ...reviewRecipe,
                            macros: { ...reviewRecipe.macros, calories: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Bílkoviny (g)</label>
                        <input
                          type="number"
                          value={reviewRecipe.macros?.protein ?? ""}
                          onChange={(e) => setReviewRecipe({
                            ...reviewRecipe,
                            macros: { ...reviewRecipe.macros, protein: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Sacharidy (g)</label>
                        <input
                          type="number"
                          value={reviewRecipe.macros?.carbs ?? ""}
                          onChange={(e) => setReviewRecipe({
                            ...reviewRecipe,
                            macros: { ...reviewRecipe.macros, carbs: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Cukry (g)</label>
                        <input
                          type="number"
                          value={reviewRecipe.macros?.sugars ?? ""}
                          onChange={(e) => setReviewRecipe({
                            ...reviewRecipe,
                            macros: { ...reviewRecipe.macros, sugars: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Tuky (g)</label>
                        <input
                          type="number"
                          value={reviewRecipe.macros?.fat ?? ""}
                          onChange={(e) => setReviewRecipe({
                            ...reviewRecipe,
                            macros: { ...reviewRecipe.macros, fat: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Ingredients View (Editable textarea list) */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Suroviny (jeden řádek = jedna surovina, sekce např. [Těsto])</label>
                    <textarea
                      rows={6}
                      value={ingredientsText}
                      onChange={(e) => setIngredientsText(e.target.value)}
                      placeholder="[Těsto]&#10;100 g mouka&#10;2 ks vejce&#10;&#10;[Krém]&#10;200 ml mléko"
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                    />
                  </div>

                  {/* Instructions View (Editable textarea list) */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Postup (jeden řádek = jeden krok)</label>
                    <textarea
                      rows={6}
                      value={instructionsText}
                      onChange={(e) => setInstructionsText(e.target.value)}
                      placeholder="1. Smícháme mouku s cukrem.&#10;2. Přidáme vejce a mléko.&#10;3. Smažíme na pánvi."
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                    />
                  </div>
                </div>

                {/* Right Column: AI Assistant Chat (lg:col-span-5) */}
                <div className="lg:col-span-5 flex flex-col h-[550px] lg:h-[650px] border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 rounded-3xl p-5 shadow-inner">
                  {/* Chat Header */}
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-neutral-200 dark:border-neutral-800">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-emerald-100 dark:bg-emerald-950/60 rounded-xl text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-neutral-800 dark:text-neutral-200">AI Kuchařský Pomocník</h4>
                        <p className="text-[9px] text-neutral-400">Upravte recept konverzací</p>
                      </div>
                    </div>

                    {/* Model Selector */}
                    <select
                      value={selectedChatModel}
                      onChange={(e) => setSelectedChatModel(e.target.value)}
                      className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2 py-1 text-[10px] font-bold text-neutral-800 dark:text-neutral-200 focus:outline-none cursor-pointer"
                    >
                      <option value="@cf/meta/llama-4-scout-17b-16e-instruct">Llama 4 Scout (MoE)</option>
                      <option value="@cf/meta/llama-3.1-70b-instruct">Llama 3.1 70B</option>
                      <option value="@cf/meta/llama-3.1-8b-instruct">Llama 3.1 8B</option>
                      <option value="@cf/mistral/mistral-7b-instruct-v0.2">Mistral 7B</option>
                      <option value="@cf/qwen/qwen1.5-14b-chat">Qwen 14B</option>
                    </select>
                  </div>

                  {/* Messages Area */}
                  <div className="flex-1 overflow-y-auto space-y-3 mb-3 pr-1 text-xs">
                    {chatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm leading-relaxed ${
                            msg.role === "user"
                              ? "bg-emerald-600 text-white rounded-br-none"
                              : "bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border border-neutral-100 dark:border-neutral-800/40 rounded-bl-none"
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800/40 rounded-2xl rounded-bl-none px-3.5 py-2.5 shadow-sm flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                          <span className="text-neutral-400 text-[10px]">AI přemýšlí a upravuje recept...</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Input Area */}
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            handleSendChatMessage(e);
                          }
                        }}
                        disabled={chatLoading}
                        placeholder="Např.: Uber mouku a přidej 20g kokosu..."
                        className="flex-1 px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={chatLoading || !chatInput.trim()}
                        onClick={handleSendChatMessage}
                        className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setReviewRecipe(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all cursor-pointer text-center"
                >
                  Zrušit
                </button>
                <button
                  type="button"
                  onClick={handleSaveRecipe}
                  disabled={savingLoading}
                  className="flex-1 flex justify-center items-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {savingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}
                  <span>Uložit do kuchařky</span>
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Manual Creation Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-md w-full p-6 shadow-xl border border-neutral-100 dark:border-neutral-800 transition-all">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Přidat nový recept</h3>
              <button onClick={() => setShowManualModal(false)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-neutral-400 mb-4 leading-relaxed">
                Chcete napsat recept ručně, nebo ho nechat vygenerovat z hrubého popisu pomocí AI?
              </p>

              <button
                onClick={() => {
                  setReviewRecipe({
                    title: "Nový recept",
                    description: "",
                    servings: { default: 4, unit: "porcí" },
                    timing: { prep_time_minutes: 10, cook_time_minutes: 20, total_time_minutes: 30 },
                    difficulty: "medium",
                    categories: [],
                    ingredients: [{ section: "Suroviny", items: [] }],
                    instructions: []
                  });
                  setIngredientsText("");
                  setInstructionsText("");
                  setShowManualModal(false);
                }}
                className="w-full flex items-center justify-between p-4 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 rounded-2xl border border-neutral-200 dark:border-neutral-700 transition-all text-left cursor-pointer group"
              >
                <div>
                  <span className="block text-sm font-bold text-neutral-950 dark:text-white">Čistý formulář</span>
                  <span className="block text-xs text-neutral-400 mt-1">Zadat recept ručně políčko po políčku</span>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => {
                  setShowInstagramTextModal(true);
                  setShowManualModal(false);
                }}
                className="w-full flex items-center justify-between p-4 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 rounded-2xl border border-neutral-200 dark:border-neutral-700 transition-all text-left cursor-pointer group"
              >
                <div>
                  <span className="block text-sm font-bold text-neutral-950 dark:text-white">Hrubý text / AI asistent</span>
                  <span className="block text-xs text-neutral-400 mt-1">Vložte seznam surovin a postup, AI z nich udělá strukturu</span>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
