"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { APP_VERSION, BUILD_ID } from "@/lib/version";
import {
  formatDifficulty,
  formatIngredientsToText,
  formatInstructionsToText,
  parseIngredientsText,
  parseInstructionsText,
} from "@/lib/recipe-text";
import { 
  ArrowLeft, 
  Clock, 
  Gauge, 
  Users, 
  Edit3, 
  Trash2, 
  Share2, 
  Play, 
  Pause, 
  RotateCcw, 
  X, 
  Maximize2, 
  ChevronLeft, 
  ChevronRight, 
  Check, 
  Square, 
  CheckSquare, 
  Loader2,
  Lock,
  Globe,
  Copy,
  Calculator,
  Send,
  Sparkles,
  Sun,
  Moon
} from "lucide-react";

interface RecipeDetailProps {
  recipe: any;
  permission: string; // 'owner' | 'editor' | 'reader'
  user: any;
  masterRecipe: any | null;
  variants: any[];
}

export default function RecipeDetail({ recipe: initialRecipe, permission, user, masterRecipe, variants: initialVariants }: RecipeDetailProps) {
  const router = useRouter();
  const [recipe, setRecipe] = useState(initialRecipe);
  const [variants, setVariants] = useState<any[]>(initialVariants || []);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const showSuccess = (message: string) => {
    setErrorMsg(null);
    setSuccessMsg(message);
  };

  const showError = (message: string) => {
    setSuccessMsg(null);
    setErrorMsg(message);
  };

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
  const master = masterRecipe || (initialRecipe.parent_recipe_id ? null : initialRecipe);

  const [servings, setServings] = useState(recipe.servings?.default || 4);
  const defaultServings = recipe.servings?.default || 4;

  // Custom ingredients scaling state
  const [customIngredients, setCustomIngredients] = useState<any[] | null>(null);
  const [lastEditedIngredient, setLastEditedIngredient] = useState<any | null>(null);

  // Custom variant save modal state
  const [showSaveVariantModal, setShowSaveVariantModal] = useState(false);
  const [saveOption, setSaveOption] = useState<"master" | "variant">(permission === "owner" ? "master" : "variant");
  const [variantName, setVariantName] = useState("");
  const [variantIsPublic, setVariantIsPublic] = useState(false);

  // Checklist states
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  // Macros calculation states
  const [macroMode, setMacroMode] = useState<"serving" | "whole">("serving");
  const calculateMacro = (value: number | null | undefined) => {
    if (value === null || value === undefined) return "-";
    const multiplier = macroMode === "whole" ? servings : 1;
    const finalVal = value * multiplier;
    return Number(finalVal.toFixed(1));
  };

  // UI States
  const [cookingMode, setCookingMode] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [videoError, setVideoError] = useState(false);

  // Sharing states
  const [shareEmail, setShareEmail] = useState("");
  const [shareLevel, setShareLevel] = useState<"reader" | "editor">("reader");
  const [sharesList, setSharesList] = useState<any[]>([]);
  const [shareError, setShareError] = useState<string | null>(null);

  // Edit states
  const [editRecipe, setEditRecipe] = useState<any>({ ...recipe });
  const [ingredientsText, setIngredientsText] = useState("");
  const [instructionsText, setInstructionsText] = useState("");

  // Refiner Chat States
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [selectedChatModel, setSelectedChatModel] = useState("@cf/meta/llama-3.1-70b-instruct");
  const [macrosLoading, setMacrosLoading] = useState(false);

  useEffect(() => {
    if (showEditModal) {
      setChatMessages([
        { role: "assistant", text: "Ahoj! Jsem tvůj AI kuchařský pomocník. Můžeme upravit suroviny, postup, porce nebo cokoliv jiného. Co bys chtěl změnit?" }
      ]);
      setChatInput("");
    } else {
      setChatMessages([]);
    }
  }, [showEditModal]);

  const handleSendChatMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const userText = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", text: userText }]);
    setChatLoading(true);

    try {
      const parsedRecipe = {
        ...editRecipe,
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

      setEditRecipe(data.recipe);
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
    if (macrosLoading) return;

    setMacrosLoading(true);

    try {
      const parsedRecipe = {
        ...editRecipe,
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

      setEditRecipe(data.recipe);
      showSuccess("Nutriční hodnoty byly úspěšně přepočítány!");
    } catch (err: any) {
      console.error(err);
      showError(err.message || "Nepodařilo se přepočítat makra.");
    } finally {
      setMacrosLoading(false);
    }
  };

  // Removed useEffect that reset input states during keystrokes

  // Sync state and reset custom scaling when recipe version switches
  useEffect(() => {
    setServings(recipe.servings?.default || 4);
    setCheckedIngredients({});
    setCheckedSteps({});
    setCustomIngredients(null);
    setLastEditedIngredient(null);
    setEditRecipe({ ...recipe });
    setVideoError(false);
  }, [recipe]);

  const getIngredientAmount = (sIdx: number, iIdx: number, defaultAmount: number | null | undefined) => {
    if (defaultAmount === null || defaultAmount === undefined) return "";
    
    if (customIngredients) {
      const val = customIngredients[sIdx]?.items[iIdx]?.amount;
      return val !== undefined && val !== null ? val : "";
    }
    
    return scaleQuantity(defaultAmount);
  };

  const handleIngredientAmountChange = (sIdx: number, iIdx: number, val: number | null) => {
    let newIngredients: any[];
    if (!customIngredients) {
      newIngredients = (recipe.ingredients || []).map((section: any) => ({
        ...section,
        items: (section.items || []).map((item: any) => ({
          ...item,
          amount: item.amount !== null && item.amount !== undefined ? scaleQuantity(item.amount) : null
        }))
      }));
    } else {
      newIngredients = JSON.parse(JSON.stringify(customIngredients));
    }

    const oldValue = newIngredients[sIdx]?.items[iIdx]?.amount || 0;

    if (newIngredients[sIdx]?.items[iIdx]) {
      newIngredients[sIdx].items[iIdx].amount = val;
      setLastEditedIngredient({ sIdx, iIdx, oldValue });
    }
    
    setCustomIngredients(newIngredients);
  };

  const handleScaleProportionally = () => {
    if (!customIngredients || !lastEditedIngredient) return;
    
    const { sIdx, iIdx, oldValue } = lastEditedIngredient;
    const newValue = customIngredients[sIdx]?.items[iIdx]?.amount;
    
    if (!newValue || !oldValue || oldValue === 0) return;
    
    const ratio = newValue / oldValue;
    
    const newIngredients = customIngredients.map((section: any, sIdx2: number) => ({
      ...section,
      items: (section.items || []).map((item: any, iIdx2: number) => {
        if (sIdx === sIdx2 && iIdx === iIdx2) return item;
        
        return {
          ...item,
          amount: item.amount ? parseFloat((item.amount * ratio).toFixed(2)) : null
        };
      })
    }));

    if (recipe.macros) {
      const updatedMacros = {
        ...recipe.macros,
        calories: recipe.macros.calories ? Math.round(recipe.macros.calories * ratio) : null,
        protein: recipe.macros.protein ? parseFloat((recipe.macros.protein * ratio).toFixed(1)) : null,
        carbs: recipe.macros.carbs ? parseFloat((recipe.macros.carbs * ratio).toFixed(1)) : null,
        fat: recipe.macros.fat ? parseFloat((recipe.macros.fat * ratio).toFixed(1)) : null,
        sugars: recipe.macros.sugars ? parseFloat((recipe.macros.sugars * ratio).toFixed(1)) : null,
      };
      setRecipe((prev: any) => ({ ...prev, macros: updatedMacros }));
    }

    const newServings = Math.max(1, Math.round(servings * ratio));
    setServings(newServings);

    setCustomIngredients(newIngredients);
    setLastEditedIngredient(null);
  };

  const handleSaveCustomIngredients = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const finalIngredients = customIngredients || recipe.ingredients;
      
      if (saveOption === "master" && permission === "owner") {
        const res = await fetch("/api/recipes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...recipe,
            ingredients: finalIngredients,
            servings: { default: servings, unit: recipe.servings?.unit || "porce" }
          })
        });
        
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Uložení selhalo.");
        
        setRecipe(data.recipe);
        setCustomIngredients(null);
        setLastEditedIngredient(null);
        setShowSaveVariantModal(false);
        router.refresh();
      } else {
        const res = await fetch("/api/recipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: recipe.title,
            description: recipe.description,
            servings: { default: servings, unit: recipe.servings?.unit || "porce" },
            difficulty: recipe.difficulty,
            categories: recipe.categories,
            ingredients: finalIngredients,
            instructions: recipe.instructions,
            media: recipe.media,
            source: recipe.source,
            macros: recipe.macros,
            parent_recipe_id: master?.id || recipe.id,
            variant_name: variantName,
            is_public: variantIsPublic
          })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Uložení varianty selhalo.");

        setVariants((prev) => [...prev, data.recipe]);
        setRecipe(data.recipe);
        setCustomIngredients(null);
        setLastEditedIngredient(null);
        setShowSaveVariantModal(false);
        router.refresh();
      }
    } catch (err: any) {
      showError(err.message || "Nepodařilo se uložit změny.");
    } finally {
      setLoading(false);
    }
  };

  const handleVersionChange = (recipeId: string) => {
    if (recipeId === master?.id) {
      setRecipe(master);
    } else {
      const selected = variants.find((v) => v.id === recipeId);
      if (selected) {
        setRecipe(selected);
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const diffX = touchStartX.current - touchEndX.current;
    const threshold = 50;

    if (diffX > threshold) {
      if (currentStepIndex < steps.length - 1) {
        setCurrentStepIndex((prev) => prev + 1);
      } else {
        setCookingMode(false);
        showSuccess("Vaření dokončeno! Dobrou chuť!");
      }
    } else if (diffX < -threshold) {
      setCurrentStepIndex((prev) => Math.max(0, prev - 1));
    }

    touchStartX.current = null;
    touchEndX.current = null;
  };

  // Timer states (for Cooking Mode)
  const [timerRunning, setTimerRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // Touch swipe states
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const steps = recipe.instructions || [];
  const currentStep = steps[currentStepIndex];

  // Load shares list when share modal opens
  useEffect(() => {
    if (showShareModal && permission === "owner") {
      fetchShares();
    }
  }, [showShareModal]);

  // Handle step timer logic
  useEffect(() => {
    if (cookingMode && currentStep?.duration_seconds) {
      setTimeLeft(currentStep.duration_seconds);
      setTimerRunning(false);
    }
  }, [currentStepIndex, cookingMode]);

  useEffect(() => {
    if (timerRunning && timeLeft > 0) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && timerRunning) {
      setTimerRunning(false);
      // Play a simple browser alert sound
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        osc.connect(audioCtx.destination);
        osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
        osc.start();
        osc.stop(audioCtx.currentTime + 0.5);
      } catch (e) {
        console.error("Audio beep failed:", e);
      }
      showSuccess("Časovač vypršel!");
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerRunning, timeLeft]);

  // Fetch recipe share list
  const fetchShares = async () => {
    try {
      const res = await fetch(`/api/recipes/share?recipeId=${recipe.id}`);
      const data = await res.json();
      if (res.ok) {
        setSharesList(data.shares || []);
      }
    } catch (err) {
      console.error("Failed to load shares:", err);
    }
  };

  // Share Recipe Action
  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareEmail) return;

    setShareLoading(true);
    setShareError(null);

    try {
      const res = await fetch("/api/recipes/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipeId: recipe.id,
          email: shareEmail,
          permissionLevel: shareLevel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sdílení selhalo.");
      }

      setShareEmail("");
      fetchShares();
    } catch (err: any) {
      setShareError(err.message || "Uživatel nebyl nalezen.");
    } finally {
      setShareLoading(false);
    }
  };

  // Delete Recipe Action
  const handleDelete = async () => {
    if (!confirm("Opravdu chcete tento recept smazat? Tato akce je nevratná.")) return;
    setLoading(true);

    try {
      const res = await fetch(`/api/recipes?id=${recipe.id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        router.refresh();
        router.push("/");
      } else {
        showError("Smazání selhalo.");
      }
    } catch (err) {
      console.error(err);
      showError("Chyba při mazání receptu.");
    } finally {
      setLoading(false);
    }
  };

  // Update Recipe Action
  const handleUpdateRecipe = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);

    try {
      const parsedRecipe = {
        ...editRecipe,
        ingredients: parseIngredientsText(ingredientsText),
        instructions: parseInstructionsText(instructionsText),
      };

      const res = await fetch("/api/recipes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedRecipe),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Úprava receptu selhala.");
      }

      setRecipe(data.recipe);
      setEditRecipe(data.recipe);
      setShowEditModal(false);
      router.refresh();
    } catch (err: any) {
      showError(err.message || "Nepodařilo se uložit změny.");
    } finally {
      setLoading(false);
    }
  };

  // Helper to scale quantities
  const scaleQuantity = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return "";
    const scaled = (amount * servings) / defaultServings;
    return parseFloat(scaled.toFixed(2));
  };

  // Formatting seconds into MM:SS
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins}:${remainingSecs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex-1 flex flex-col bg-neutral-50 dark:bg-neutral-950 font-sans min-h-screen text-neutral-800 dark:text-neutral-200">

      {(errorMsg || successMsg) && (
        <div
          className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-2xl text-sm font-medium border shadow-lg flex justify-between items-center gap-3 ${
            errorMsg
              ? "bg-rose-50 dark:bg-rose-950/90 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/30"
              : "bg-emerald-50 dark:bg-emerald-950/90 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30"
          }`}
        >
          <span>{errorMsg || successMsg}</span>
          <button
            onClick={() => {
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            aria-label="Zavřít"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      
      {/* Top Header bar */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border-b border-neutral-100 dark:border-neutral-800 py-4 px-6 md:px-12 flex justify-between items-center transition-colors">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-1 text-sm font-semibold text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white transition-colors cursor-pointer">
            <ArrowLeft className="w-4 h-4" />
            <span>Zpět na přehled</span>
          </Link>
          <span className="hidden sm:inline-block text-[9px] font-mono text-neutral-400 dark:text-neutral-500 bg-neutral-50 dark:bg-neutral-950 px-1.5 py-0.5 rounded border border-neutral-100 dark:border-neutral-800">
            v{APP_VERSION} ({BUILD_ID})
          </span>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition-all cursor-pointer flex items-center gap-1.5"
            title={theme === "light" ? "Přepnout na tmavý režim" : "Přepnout na světlý režim"}
          >
            {theme === "light" ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
          </button>

          {permission === "owner" && (
            <>
              <button
                onClick={() => setShowShareModal(true)}
                className="p-2 rounded-xl text-neutral-500 hover:text-emerald-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-emerald-400 dark:hover:bg-neutral-800 transition-all cursor-pointer flex items-center gap-1.5"
                title="Sdílet recept"
              >
                <Share2 className="w-4 h-4" />
                <span className="hidden lg:inline text-xs font-semibold">Sdílet</span>
              </button>
              <button
                onClick={handleDelete}
                disabled={loading}
                className="p-2 rounded-xl text-neutral-500 hover:text-rose-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-rose-400 dark:hover:bg-neutral-800 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                title="Smazat recept"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span className="hidden lg:inline text-xs font-semibold">Smazat</span>
              </button>
            </>
          )}

          <button
            onClick={() => {
              setVariantName(`${recipe.title} - Moje verze`);
              setSaveOption("variant");
              setShowSaveVariantModal(true);
            }}
            className="p-2 rounded-xl text-neutral-500 hover:text-emerald-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-emerald-400 dark:hover:bg-neutral-800 transition-all cursor-pointer flex items-center gap-1.5"
            title="Vytvořit variantu (kopii) receptu"
          >
            <Copy className="w-4 h-4" />
            <span className="hidden sm:inline text-xs font-semibold">Vytvořit variantu</span>
          </button>

          {(permission === "owner" || permission === "editor") && (
            <button
              onClick={() => {
                setEditRecipe({ ...recipe });
                setIngredientsText(formatIngredientsToText(recipe.ingredients));
                setInstructionsText(formatInstructionsToText(recipe.instructions));
                setShowEditModal(true);
              }}
              className="p-2 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition-all cursor-pointer flex items-center gap-1.5"
              title="Upravit recept"
            >
              <Edit3 className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-semibold">Upravit</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Details Wrapper */}
      <main className="max-w-4xl w-full mx-auto px-6 py-8 md:px-12 flex flex-col gap-5">
        
        {/* Banner section */}
        {recipe.media?.videos && recipe.media.videos.length > 0 && !videoError ? (
          <div className="h-64 md:h-96 w-full rounded-3xl overflow-hidden relative shadow-sm border border-neutral-100 dark:border-neutral-800 bg-black">
            <video 
              src={recipe.media.videos[0]} 
              poster={recipe.media.cover_image} 
              controls 
              onError={() => setVideoError(true)}
              className="w-full h-full object-contain"
            />
          </div>
        ) : recipe.media?.cover_image ? (
          <div className="h-64 md:h-96 w-full rounded-3xl overflow-hidden relative shadow-sm border border-neutral-100 dark:border-neutral-800">
            <img src={recipe.media.cover_image} alt={recipe.title} className="w-full h-full object-cover" />
          </div>
        ) : null}

        {/* Title and stats */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {recipe.categories?.map((cat: string) => (
              <span key={cat} className="px-2.5 py-1 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                {cat}
              </span>
            ))}
            {recipe.is_public ? (
              <span className="px-2.5 py-1 bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <Globe className="w-3 h-3" /> Veřejný
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <Lock className="w-3 h-3" /> Soukromý
              </span>
            )}

            {/* Version Switcher */}
            {(variants.length > 0 || recipe.parent_recipe_id) && (
              <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[10px] font-bold uppercase tracking-wider">
                <span className="text-neutral-500 dark:text-neutral-450">Verze:</span>
                <select
                  value={recipe.id}
                  onChange={(e) => handleVersionChange(e.target.value)}
                  className="bg-transparent text-[10px] font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 border-none focus:outline-none cursor-pointer"
                >
                  <option value={master?.id} className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200">
                    Originál
                  </option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id} className="bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200">
                      {v.variant_name || "Bezejmenná varianta"} ({v.is_public ? "veřejná" : "soukromá"})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-neutral-950 dark:text-white leading-tight">
            {recipe.title}
          </h1>

          {recipe.source?.url && (
            <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5 -mt-2">
              <span className="font-semibold">Zdroj:</span>
              <a 
                href={recipe.source.url} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 font-semibold"
              >
                Otevřít původní odkaz
              </a>
            </div>
          )}

          {recipe.description && (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-2xl">
              {recipe.description}
            </p>
          )}

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-3 gap-4 py-4 border-y border-neutral-100 dark:border-neutral-800 text-center text-xs font-bold uppercase tracking-wider text-neutral-400">
            <div className="flex flex-col gap-1 items-center justify-center border-r border-neutral-100 dark:border-neutral-800">
              <Clock className="w-4 h-4 text-emerald-500" />
              <span>Celkem</span>
              <span className="text-sm font-black text-neutral-900 dark:text-white mt-1">
                {recipe.timing?.total_time_minutes || 30} minut
              </span>
            </div>
            <div className="flex flex-col gap-1 items-center justify-center border-r border-neutral-100 dark:border-neutral-800">
              <Gauge className="w-4 h-4 text-emerald-500" />
              <span>Náročnost</span>
              <span className="text-sm font-black text-neutral-900 dark:text-white mt-1">
                {formatDifficulty(recipe.difficulty)}
              </span>
            </div>
            <div className="flex flex-col gap-1 items-center justify-center">
              <Users className="w-4 h-4 text-emerald-500" />
              <span>Porce</span>
              <div className="flex items-center gap-2 mt-1">
                <button
                  onClick={() => setServings((prev: number) => Math.max(1, prev - 1))}
                  className="w-5 h-5 flex items-center justify-center rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-black cursor-pointer text-xs"
                >
                  -
                </button>
                <span className="text-sm font-black text-neutral-900 dark:text-white">{servings}</span>
                <button
                  onClick={() => setServings((prev: number) => prev + 1)}
                  className="w-5 h-5 flex items-center justify-center rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-black cursor-pointer text-xs"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Macros card */}
          {recipe.macros && (recipe.macros.calories !== undefined || recipe.macros.protein !== undefined || recipe.macros.carbs !== undefined || recipe.macros.fat !== undefined || recipe.macros.sugars !== undefined) && (
            <div className="mt-6 p-5 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 transition-colors shadow-sm">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-4">
                <span className="text-xs font-black uppercase tracking-wider text-neutral-400">Makra a nutriční hodnoty</span>
                
                {/* Toggle 1 porce / celek */}
                <div className="flex bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setMacroMode("serving")}
                    className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${macroMode === "serving" ? "bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-sm" : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-300"}`}
                  >
                    1 porce
                  </button>
                  <button
                    type="button"
                    onClick={() => setMacroMode("whole")}
                    className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${macroMode === "whole" ? "bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-sm" : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-300"}`}
                  >
                    Celý recept ({defaultServings} {defaultServings === 1 ? 'porce' : defaultServings < 5 ? 'porce' : 'porcí'})
                  </button>
                </div>
              </div>

              <div className={`grid gap-3 text-center ${recipe.macros.sugars !== null && recipe.macros.sugars !== undefined ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
                <div className="p-2.5 sm:p-3 bg-neutral-50 dark:bg-neutral-950 rounded-2xl border border-neutral-100 dark:border-neutral-800/30">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Kalorie</span>
                  <span className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white block mt-0.5">
                    {calculateMacro(recipe.macros.calories)} <span className="text-[10px] font-normal text-neutral-500">kcal</span>
                  </span>
                </div>
                <div className="p-2.5 sm:p-3 bg-neutral-50 dark:bg-neutral-950 rounded-2xl border border-neutral-100 dark:border-neutral-800/30">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Bílkoviny</span>
                  <span className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white block mt-0.5">
                    {calculateMacro(recipe.macros.protein)} <span className="text-[10px] font-normal text-neutral-500">g</span>
                  </span>
                </div>
                <div className="p-2.5 sm:p-3 bg-neutral-50 dark:bg-neutral-950 rounded-2xl border border-neutral-100 dark:border-neutral-800/30">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Sacharidy</span>
                  <span className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white block mt-0.5">
                    {calculateMacro(recipe.macros.carbs)} <span className="text-[10px] font-normal text-neutral-500">g</span>
                  </span>
                </div>
                {recipe.macros.sugars !== null && recipe.macros.sugars !== undefined && (
                  <div className="p-2.5 sm:p-3 bg-neutral-50 dark:bg-neutral-950 rounded-2xl border border-neutral-100 dark:border-neutral-800/30">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Cukry</span>
                    <span className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white block mt-0.5">
                      {calculateMacro(recipe.macros.sugars)} <span className="text-[10px] font-normal text-neutral-500">g</span>
                    </span>
                  </div>
                )}
                <div className="p-2.5 sm:p-3 bg-neutral-50 dark:bg-neutral-950 rounded-2xl border border-neutral-100 dark:border-neutral-800/30">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Tuky</span>
                  <span className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white block mt-0.5">
                    {calculateMacro(recipe.macros.fat)} <span className="text-[10px] font-normal text-neutral-500">g</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Recipe Content (Ingredients & Steps) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* Ingredients list (4 cols) */}
          <div className="md:col-span-5 bg-white dark:bg-neutral-900 rounded-3xl p-6 shadow-sm border border-neutral-100 dark:border-neutral-800 transition-colors">
            <h3 className="text-lg font-bold text-neutral-950 dark:text-white mb-6">Ingredience</h3>
            
            <div className="space-y-6">
              {recipe.ingredients?.map((section: any, sIdx: number) => (
                <div key={sIdx} className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    {section.section || "Základ receptu"}
                  </h4>
                  <ul className="space-y-2">
                    {section.items?.map((item: any, iIdx: number) => {
                      const key = `${sIdx}-${iIdx}`;
                      return (
                        <li
                          key={iIdx}
                          onClick={() => setCheckedIngredients((prev) => ({ ...prev, [key]: !prev[key] }))}
                          className="flex items-start gap-2.5 text-sm select-none cursor-pointer group"
                        >
                          <span className="mt-0.5 text-neutral-400 group-hover:text-emerald-500 transition-colors">
                            {checkedIngredients[key] ? (
                              <CheckSquare className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </span>
                          <span className={`leading-relaxed flex items-center flex-wrap gap-1.5 ${checkedIngredients[key] ? "line-through text-neutral-400 dark:text-neutral-500" : "text-neutral-700 dark:text-neutral-300"}`}>
                            {item.amount !== null && item.amount !== undefined ? (
                              <input
                                type="number"
                                step="any"
                                value={getIngredientAmount(sIdx, iIdx, item.amount)}
                                onChange={(e) => {
                                  const val = e.target.value === "" ? null : parseFloat(e.target.value);
                                  handleIngredientAmountChange(sIdx, iIdx, val);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="w-16 px-1.5 py-0.5 text-center font-semibold text-neutral-900 dark:text-white bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs inline-block"
                              />
                            ) : null}
                            {item.unit && <span className="text-neutral-500">{item.unit}</span>}
                            <span>{item.name}</span>
                            {item.is_optional && <span className="text-[10px] text-neutral-400 italic"> (volitelné)</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}

              {customIngredients && (
                <div className="mt-6 p-4 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-2xl space-y-3">
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-medium">
                    Upravili jste množství ingrediencí. Co chcete udělat?
                  </div>
                  <div className="flex flex-col gap-2">
                    {lastEditedIngredient && (
                      <button
                        type="button"
                        onClick={handleScaleProportionally}
                        className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm text-center"
                      >
                        Přepočítat ostatní suroviny poměrově
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setVariantName(`${recipe.title} - Moje verze`);
                        setShowSaveVariantModal(true);
                      }}
                      className="w-full py-2 px-3 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-neutral-800 dark:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer text-center"
                    >
                      Uložit variantu / upravit recept
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomIngredients(null);
                        setLastEditedIngredient(null);
                      }}
                      className="w-full py-2 px-3 bg-neutral-100 dark:bg-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-600 text-neutral-600 dark:text-neutral-300 rounded-xl text-xs font-semibold transition-all cursor-pointer text-center"
                    >
                      Zrušit změny
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Steps Instructions (7 cols) */}
          <div className="md:col-span-7 space-y-6">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Postup vaření</h3>
              {steps.length > 0 && (
                <button
                  onClick={() => {
                    setCurrentStepIndex(0);
                    setCookingMode(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Vařit v režimu</span>
                </button>
              )}
            </div>

            <ol className="space-y-3">
              {steps.map((inst: any, idx: number) => (
                <li
                  key={idx}
                  onClick={() => setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  className="bg-white dark:bg-neutral-900 rounded-2xl p-3.5 shadow-sm border border-neutral-100 dark:border-neutral-800 hover:border-neutral-200 dark:hover:border-neutral-700 transition-all flex items-start gap-3 cursor-pointer select-none"
                >
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    checkedSteps[idx] 
                      ? "bg-emerald-500 text-white" 
                      : "bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400"
                  }`}>
                    {idx + 1}
                  </span>
                  
                  <div className="flex-1">
                    <p className={`text-sm leading-relaxed ${checkedSteps[idx] ? "line-through text-neutral-400 dark:text-neutral-500" : "text-neutral-700 dark:text-neutral-300"}`}>
                      {inst.text}
                    </p>
                    {inst.duration_seconds && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold uppercase mt-2">
                        <Clock className="w-3 h-3" />
                        <span>{inst.duration_seconds / 60} minut</span>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>

        </div>

      </main>

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-md w-full p-6 shadow-xl border border-neutral-100 dark:border-neutral-800 transition-all">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Sdílet recept</h3>
              <button onClick={() => setShowShareModal(false)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleShare} className="space-y-4">
              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">E-mail uživatele</label>
                  <input
                    type="email"
                    required
                    value={shareEmail}
                    onChange={(e) => setShareEmail(e.target.value)}
                    placeholder="kuchar@seznam.cz"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Úroveň</label>
                  <select
                    value={shareLevel}
                    onChange={(e) => setShareLevel(e.target.value as any)}
                    className="w-full px-2 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                  >
                    <option value="reader">Čtenář</option>
                    <option value="editor">Editor</option>
                  </select>
                </div>
              </div>

              {shareError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-medium border border-rose-100 dark:border-rose-900/30">
                  {shareError}
                </div>
              )}

              <button
                type="submit"
                disabled={shareLoading || !shareEmail}
                className="w-full flex justify-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {shareLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Nasdílet"}
              </button>
            </form>

            {/* List of currently shared users */}
            <div className="mt-8 border-t border-neutral-100 dark:border-neutral-800 pt-6">
              <h4 className="text-xs font-black uppercase tracking-wider text-neutral-400 mb-3">S kým je sdíleno</h4>
              {sharesList.length === 0 ? (
                <p className="text-xs text-neutral-400 italic">Tento recept zatím není s nikým sdílen.</p>
              ) : (
                <ul className="space-y-3.5">
                  {sharesList.map((share: any) => (
                    <li key={share.userId} className="flex justify-between items-center text-xs">
                      <span className="font-medium">{share.email}</span>
                      <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 rounded text-[10px] uppercase font-bold tracking-wider">
                        {share.permission === "editor" ? "editor" : "čtenář"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Recipe Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-5xl w-full p-6 md:p-8 shadow-xl border border-neutral-100 dark:border-neutral-800 my-8 transition-all">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Upravit recept</h3>
              <button onClick={() => setShowEditModal(false)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left Column: Form Editor (lg:col-span-7) */}
                <div className="lg:col-span-7 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Název receptu</label>
                      <input
                        type="text"
                        required
                        value={editRecipe.title || ""}
                        onChange={(e) => setEditRecipe({ ...editRecipe, title: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Kategorie (oddělené čárkou)</label>
                      <input
                        type="text"
                        value={editRecipe.categories?.join(", ") || ""}
                        onChange={(e) => setEditRecipe({ 
                          ...editRecipe, 
                          categories: e.target.value.split(",").map(c => c.trim()).filter(Boolean) 
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Popis</label>
                    <textarea
                      rows={2}
                      value={editRecipe.description || ""}
                      onChange={(e) => setEditRecipe({ ...editRecipe, description: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Porce</label>
                      <input
                        type="number"
                        value={editRecipe.servings?.default || 4}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          servings: { ...editRecipe.servings, default: parseInt(e.target.value) || 4 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Příprava (min)</label>
                      <input
                        type="number"
                        value={editRecipe.timing?.prep_time_minutes || 15}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          timing: { ...editRecipe.timing, prep_time_minutes: parseInt(e.target.value) || 0 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Vaření (min)</label>
                      <input
                        type="number"
                        value={editRecipe.timing?.cook_time_minutes || 30}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          timing: { ...editRecipe.timing, cook_time_minutes: parseInt(e.target.value) || 0 }
                        })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Celkem (min)</label>
                      <input
                        type="number"
                        value={editRecipe.timing?.total_time_minutes || 45}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          timing: { ...editRecipe.timing, total_time_minutes: parseInt(e.target.value) || 0 }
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
                          value={editRecipe.macros?.calories ?? ""}
                          onChange={(e) => setEditRecipe({
                            ...editRecipe,
                            macros: { ...editRecipe.macros, calories: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Bílkoviny (g)</label>
                        <input
                          type="number"
                          value={editRecipe.macros?.protein ?? ""}
                          onChange={(e) => setEditRecipe({
                            ...editRecipe,
                            macros: { ...editRecipe.macros, protein: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Sacharidy (g)</label>
                        <input
                          type="number"
                          value={editRecipe.macros?.carbs ?? ""}
                          onChange={(e) => setEditRecipe({
                            ...editRecipe,
                            macros: { ...editRecipe.macros, carbs: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Cukry (g)</label>
                        <input
                          type="number"
                          value={editRecipe.macros?.sugars ?? ""}
                          onChange={(e) => setEditRecipe({
                            ...editRecipe,
                            macros: { ...editRecipe.macros, sugars: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-500 mb-0.5">Tuky (g)</label>
                        <input
                          type="number"
                          value={editRecipe.macros?.fat ?? ""}
                          onChange={(e) => setEditRecipe({
                            ...editRecipe,
                            macros: { ...editRecipe.macros, fat: parseFloat(e.target.value) || null }
                          })}
                          className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Media and Source URLs */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Zdrojová URL receptu</label>
                      <input
                        type="url"
                        value={editRecipe.source?.url || ""}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          source: { ...(editRecipe.source || {}), url: e.target.value }
                        })}
                        placeholder="https://..."
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">URL Náhledového obrázku</label>
                      <input
                        type="url"
                        value={editRecipe.media?.cover_image || ""}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          media: { ...(editRecipe.media || {}), cover_image: e.target.value }
                        })}
                        placeholder="https://..."
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">URL videa (Instagram/MP4)</label>
                      <input
                        type="url"
                        value={editRecipe.media?.videos?.[0] || ""}
                        onChange={(e) => setEditRecipe({
                          ...editRecipe,
                          media: { ...(editRecipe.media || {}), videos: e.target.value ? [e.target.value] : [] }
                        })}
                        placeholder="https://..."
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                      />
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

                  {/* RLS is_public setting */}
                  {permission === "owner" && (
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="is_public"
                        checked={editRecipe.is_public || false}
                        onChange={(e) => setEditRecipe({ ...editRecipe, is_public: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                      />
                      <label htmlFor="is_public" className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 cursor-pointer">
                        Zpřístupnit recept veřejně (všichni s odkazem si ho mohou přečíst)
                      </label>
                    </div>
                  )}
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
                        onClick={() => handleSendChatMessage()}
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
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all cursor-pointer text-center"
                >
                  Zrušit
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateRecipe()}
                  disabled={loading}
                  className="flex-1 flex justify-center items-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}
                  <span>Uložit změny</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Variant Save Modal */}
      {showSaveVariantModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl max-w-md w-full p-6 shadow-xl border border-neutral-100 dark:border-neutral-800 transition-all">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-neutral-950 dark:text-white">Uložit změny</h3>
              <button onClick={() => setShowSaveVariantModal(false)} className="p-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomIngredients} className="space-y-4">
              {permission === "owner" && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Typ uložení</label>
                  <div className="grid grid-cols-2 gap-2 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setSaveOption("master")}
                      className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${saveOption === "master" ? "bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-sm" : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"}`}
                    >
                      Upravit hlavní recept
                    </button>
                    <button
                      type="button"
                      onClick={() => setSaveOption("variant")}
                      className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${saveOption === "variant" ? "bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-sm" : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"}`}
                    >
                      Uložit jako variantu
                    </button>
                  </div>
                </div>
              )}

              {saveOption === "variant" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1">Název varianty</label>
                    <input
                      type="text"
                      required
                      value={variantName}
                      onChange={(e) => setVariantName(e.target.value)}
                      placeholder="např. Bez cukru, Dvojitá porce..."
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all dark:text-white"
                    />
                  </div>

                  <div className="flex items-center gap-2 py-2">
                    <input
                      type="checkbox"
                      id="variant_is_public"
                      checked={variantIsPublic}
                      onChange={(e) => setVariantIsPublic(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                    />
                    <label htmlFor="variant_is_public" className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 cursor-pointer">
                      Veřejná varianta (přístupná všem s odkazem)
                    </label>
                  </div>
                </>
              )}

              <div className="flex gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowSaveVariantModal(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all cursor-pointer text-center text-neutral-700 dark:text-neutral-300"
                >
                  Zrušit
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 flex justify-center items-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}
                  <span>Uložit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Cooking Mode Overlay */}
      {cookingMode && (
        <div 
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="fixed inset-0 z-50 bg-neutral-950 text-white flex flex-col font-sans select-none"
        >
          
          {/* Header */}
          <header className="py-4 px-6 md:px-12 border-b border-neutral-800 flex justify-between items-center">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
              Krok {currentStepIndex + 1} z {steps.length}
            </span>
            <button
              onClick={() => setCookingMode(false)}
              className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          {/* Main display step content */}
          <div className="flex-1 flex flex-col md:flex-row justify-center items-center gap-12 max-w-5xl mx-auto w-full px-6 py-8">
            
            {/* Step text */}
            <div className="flex-1 flex flex-col justify-center gap-4 text-center md:text-left">
              <span className="text-[10px] text-emerald-500 font-extrabold uppercase tracking-widest">
                {recipe.title}
              </span>
              <p className="text-2xl md:text-4xl font-semibold leading-relaxed tracking-tight text-white select-none">
                {currentStep?.text}
              </p>
            </div>

            {/* Timer visual block (If step has duration) */}
            {currentStep?.duration_seconds && (
              <div className="w-64 h-64 bg-neutral-900 border border-neutral-800 rounded-full flex flex-col items-center justify-center gap-3 relative shadow-inner">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">Časovač</span>
                <span className="text-4xl font-mono font-black text-emerald-500">{formatTime(timeLeft)}</span>
                
                {/* Timer Controls */}
                <div className="flex items-center gap-2 mt-2">
                  <button
                    onClick={() => setTimerRunning(!timerRunning)}
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer shadow-sm"
                  >
                    {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => {
                      setTimerRunning(false);
                      setTimeLeft(currentStep.duration_seconds);
                    }}
                    className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

          </div>

          {/* Footer step navigation */}
          <footer className="py-6 px-6 md:px-12 border-t border-neutral-800 flex justify-between items-center max-w-5xl w-full mx-auto">
            <button
              onClick={() => setCurrentStepIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentStepIndex === 0}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-neutral-800 hover:bg-neutral-900 disabled:opacity-30 transition-all font-semibold text-sm cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Předchozí</span>
            </button>

            <button
              onClick={() => {
                if (currentStepIndex < steps.length - 1) {
                  setCurrentStepIndex((prev) => prev + 1);
                } else {
                  setCookingMode(false);
                  showSuccess("Vaření dokončeno! Dobrou chuť!");
                }
              }}
              className="flex items-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm transition-all cursor-pointer shadow-md"
            >
              <span>{currentStepIndex === steps.length - 1 ? "Hotovo" : "Další krok"}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </footer>

        </div>
      )}

    </div>
  );
}
