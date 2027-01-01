import React, { useState, useRef, useEffect } from "react";
import { Upload, Plus, Brain, Check, RefreshCw, AlertCircle, Sparkles, FileText, Trash2, ListPlus, KeyRound } from "lucide-react";
import { LogEntry, EntrySource, IngredientItem } from "../types";
import {
  type AiConfig,
  analyzeBabyFood,
  getActiveProviderState,
  prepareImageForVision,
} from "../lib/llm";

interface LogEntryFormProps {
  onAddEntry: (entry: Omit<LogEntry, "id" | "timestamp">) => void;
  templateEntry?: LogEntry | null;
  onClearTemplate?: () => void;
  aiConfig: AiConfig;
  onOpenAiSettings: () => void;
}

export default function LogEntryForm({
  onAddEntry,
  templateEntry,
  onClearTemplate,
  aiConfig,
  onOpenAiSettings,
}: LogEntryFormProps) {
  const activeAi = getActiveProviderState(aiConfig);
  const aiProviderLabel = activeAi.isReady ? activeAi.spec.label : "AI";
  const [activeTab, setActiveTab] = useState<EntrySource>("capture");
  const [isFromTemplate, setIsFromTemplate] = useState(false);
  
  // AI Form States
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textDescription, setTextDescription] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Ingredient States (Shared across tabs)
  const [selectedIngredients, setSelectedIngredients] = useState<IngredientItem[]>([]);
  const [currentIngName, setCurrentIngName] = useState("");
  const [currentIngAmount, setCurrentIngAmount] = useState("");
  
  interface HistoricalIngredient {
    name: string;
    lastAmount: string;
  }
  const [historicalIngredients, setHistoricalIngredients] = useState<HistoricalIngredient[]>([]);

  // Function to dynamically compile historical unique logged ingredients and their most recent amount
  const refreshHistoricalIngredients = () => {
    try {
      const savedLogs = localStorage.getItem("baby_nutrition_logs");
      if (savedLogs) {
        const logs: LogEntry[] = JSON.parse(savedLogs);
        const seen = new Set<string>();
        const list: HistoricalIngredient[] = [];

        // Traverse logs from standard newest-first order
        for (const log of logs) {
          if (log.ingredients && Array.isArray(log.ingredients)) {
            for (const ing of log.ingredients) {
              const nameTrimmed = ing.name.trim();
              if (nameTrimmed) {
                const lower = nameTrimmed.toLowerCase();
                if (!seen.has(lower)) {
                  seen.add(lower);
                  list.push({
                    name: nameTrimmed,
                    lastAmount: (ing.amount || "50g").trim()
                  });
                }
              }
            }
          }
        }
        setHistoricalIngredients(list);
      } else {
        setHistoricalIngredients([]);
      }
    } catch (err) {
      console.error("Error refreshing historical ingredients:", err);
    }
  };

  // Load historical unique ingredients on mount
  useEffect(() => {
    refreshHistoricalIngredients();
  }, []);

  // Sync loaded template item into LogEntryForm states
  useEffect(() => {
    if (templateEntry) {
      setIsFromTemplate(true);
      setActiveTab(templateEntry.source);

      // Reset prior states first
      setFile(null);
      setPreviewUrl(null);
      setTextDescription("");
      setAiResult(null);
      setAnalysisError(null);
      setManualName("");
      setManualCalories("");
      setManualWater("10");
      setManualNotes("");
      setSelectedIngredients([]);

      if (templateEntry.source === "capture") {
        setTextDescription(templateEntry.supplementalDescription || templateEntry.notes || "");
        if (templateEntry.imageUrl) {
          setPreviewUrl(templateEntry.imageUrl);
        }
        setSelectedIngredients([...(templateEntry.ingredients || [])]);
      } else {
        // Manual Source Entry
        setManualName(templateEntry.foodName);
        setManualCalories(templateEntry.calories > 0 ? templateEntry.calories.toString() : "");
        setManualWater(templateEntry.waterMl.toString());
        setManualNotes(templateEntry.notes || "");
        setSelectedIngredients([...(templateEntry.ingredients || [])]);
      }

      // Smooth scroll the user back to the top form section so they can begin tuning
      document.getElementById("add_log_section_card")?.scrollIntoView({ behavior: "smooth", block: "center" });

      if (onClearTemplate) {
        onClearTemplate();
      }
    }
  }, [templateEntry, onClearTemplate]);

  const handleAddIngredient = (name: string, amount: string = "50g") => {
    const trimmedName = name.trim();
    const trimmedAmount = amount.trim() || "50g";
    if (!trimmedName) return;

    const exists = selectedIngredients.some(ing => ing.name.toLowerCase() === trimmedName.toLowerCase());
    if (exists) {
      setSelectedIngredients(prev => prev.map(ing => ing.name.toLowerCase() === trimmedName.toLowerCase() ? { ...ing, amount: trimmedAmount } : ing));
    } else {
      setSelectedIngredients(prev => [...prev, { name: trimmedName, amount: trimmedAmount }]);
    }
    setCurrentIngName("");
    setCurrentIngAmount("");
  };

  const handleSelectSuggestion = (ing: HistoricalIngredient) => {
    handleAddIngredient(ing.name, ing.lastAmount);
  };

  // AI Result / Intermediate Adjustment State
  const [aiResult, setAiResult] = useState<{
    foodName: string;
    calories: number;
    waterMl: number;
    confidence: number;
    description: string;
    supplementalDescription?: string;
    ingredients?: IngredientItem[];
  } | null>(null);

  // Manual Input Form States
  const [manualName, setManualName] = useState("");
  const [manualCalories, setManualCalories] = useState("");
  const [manualWater, setManualWater] = useState("10");
  const [manualNotes, setManualNotes] = useState("");

  // Helper: File Base64 conversion
  const fileToBase64 = (fileToConvert: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(fileToConvert);
      reader.onload = () => {
        const result = reader.result as string;
        const base64Data = result.split(",")[1];
        resolve(base64Data);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      setPreviewUrl(URL.createObjectURL(selectedFile));
      setAnalysisError(null);
      setAiResult(null);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type.startsWith("image/")) {
        setFile(droppedFile);
        setPreviewUrl(URL.createObjectURL(droppedFile));
        setAnalysisError(null);
        setAiResult(null);
      } else {
        setAnalysisError("Only image file uploads are supported for baby food analysis.");
      }
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  // Submit and call client-side BYOK AI Analyze adapter directly
  const handleAnalyzeAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAi.isReady) {
      setAnalysisError("Please connect your own AI API key in Settings first.");
      onOpenAiSettings();
      return;
    }

    if (!file && !textDescription.trim() && selectedIngredients.length === 0) {
      setAnalysisError("Please upload an image, write a description, or add ingredients of the baby food.");
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);
    setAiResult(null);

    try {
      let base64Image = "";
      let mimeType = "";

      if (file) {
        const prepared = await prepareImageForVision(file);
        base64Image = prepared.base64;
        mimeType = prepared.mimeType;
      }

      // Compile description based on free text AND the ingredient list
      let combinedDescription = textDescription.trim();
      if (selectedIngredients.length > 0) {
        const ingredientsText = selectedIngredients.map(ing => `${ing.name} ${ing.amount}`).join(", ");
        combinedDescription = `Ingredients: ${ingredientsText}. ${combinedDescription ? `Additional description: ${combinedDescription}` : ""}`;
      }

      const resultData = await analyzeBabyFood(aiConfig, {
        imageBase64: base64Image || undefined,
        mimeType: mimeType || undefined,
        description: combinedDescription || undefined,
      });

      setAiResult({
        foodName: resultData.foodName || "Analyzed Baby Food",
        calories: Number(resultData.calories) || 0,
        waterMl: Number(resultData.waterMl) || 0,
        confidence: Number(resultData.confidence) || 0.8,
        description: resultData.description || "Analyzed baby food nutrition metrics.",
        supplementalDescription: textDescription.trim() || undefined,
        ingredients: [...selectedIngredients], // persist ingredients in AI result
      });
    } catch (err: any) {
      console.error(err);
      setAnalysisError(err.message || "Failed to analyze nutrition. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Reset the AI input fields
  const handleResetAI = () => {
    setFile(null);
    setPreviewUrl(null);
    setTextDescription("");
    setAiResult(null);
    setAnalysisError(null);
    setSelectedIngredients([]); // Reset ingredients list
    setIsFromTemplate(false);
  };

  // Commit Analyzed Result to log
  const handleCommitAIResult = () => {
    if (!aiResult) return;
    
    onAddEntry({
      foodName: aiResult.foodName,
      calories: aiResult.calories,
      waterMl: aiResult.waterMl,
      confidence: aiResult.confidence,
      source: "capture",
      notes: aiResult.description,
      imageUrl: previewUrl || undefined,
      supplementalDescription: aiResult.supplementalDescription,
      ingredients: aiResult.ingredients || [],
    });

    handleResetAI();
    setTimeout(() => {
      refreshHistoricalIngredients();
    }, 100);
  };

  // Submit manual form entry
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) {
      alert("Please provide a name for the manually logged entry.");
      return;
    }

    onAddEntry({
      foodName: manualName.trim(),
      calories: Math.max(0, parseInt(manualCalories) || 0),
      waterMl: Math.max(0, parseInt(manualWater) || 0),
      source: "manual",
      notes: manualNotes.trim() || undefined,
      ingredients: [...selectedIngredients],
    });

    // Reset manual fields
    setManualName("");
    setManualCalories("");
    setManualWater("10");
    setManualNotes("");
    setSelectedIngredients([]); // Reset ingredients list
    setIsFromTemplate(false);
    setTimeout(() => {
      refreshHistoricalIngredients();
    }, 100);
  };

  // Helper to render the shared ingredient editor module
  const renderIngredientsEditor = () => {
    // Autocomplete dropdown suggestions based on active input
    const autocompleteSuggestions = currentIngName.trim()
      ? historicalIngredients
          .filter(ing => 
            ing.name.toLowerCase().includes(currentIngName.toLowerCase().trim()) &&
            !selectedIngredients.some(sel => sel.name.toLowerCase() === ing.name.toLowerCase())
          )
          .slice(0, 5)
      : [];

    return (
      <div id="ingredients_builder_panel" className="space-y-3 bg-slate-50/50 p-3.5 rounded-2xl border border-slate-100 mt-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
            <ListPlus className="w-3.5 h-3.5 text-orange-500" />
            Structured Food Ingredients
          </label>
          <span className="text-[10px] text-slate-400 font-semibold font-mono bg-white px-2 py-0.5 rounded-md border border-slate-100">
            {selectedIngredients.length} active
          </span>
        </div>

        {/* Dynamic & Historical Quick Suggestions (Starts empty, shows max 10 last distinct items) */}
        {historicalIngredients.length > 0 && (
          <div className="space-y-1">
            <span className="text-[9px] text-slate-450 font-black uppercase tracking-wider block">
              Tap Common Items to Add Instantly:
            </span>
            <div className="flex flex-wrap gap-1 max-h-[72px] overflow-y-auto pr-1">
              {historicalIngredients
                .filter(item => !selectedIngredients.some(sel => sel.name.toLowerCase() === item.name.toLowerCase()))
                .slice(0, 10)
                .map((ing, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSuggestion(ing)}
                    className="cursor-pointer text-[10px] bg-white hover:bg-orange-50/80 text-slate-650 hover:text-orange-700 border border-slate-200/50 hover:border-orange-200 px-2.5 py-0.5 rounded-lg transition-all duration-150 font-medium whitespace-nowrap active:scale-95 flex items-center gap-1"
                  >
                    <span className="text-orange-400 font-bold text-xs">+</span>
                    <span>{ing.name}</span>
                    <span className="text-[8.5px] text-slate-400 font-mono font-bold">({ing.lastAmount})</span>
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* Custom Ingredient Input Row with Autocomplete */}
        <div className="relative">
          <div className="grid grid-cols-12 gap-1.5 pt-1">
            <div className="col-span-6 relative">
              <input
                type="text"
                value={currentIngName}
                onChange={(e) => setCurrentIngName(e.target.value)}
                placeholder="e.g. Sweet potato"
                className="w-full bg-white border border-slate-200 focus:border-orange-400 rounded-xl px-2.5 py-1 text-xs focus:outline-none placeholder-slate-400 font-medium h-8"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && currentIngName.trim()) {
                    e.preventDefault();
                    handleAddIngredient(currentIngName, currentIngAmount || "50g");
                  }
                }}
              />

              {/* Autocomplete dropdown overlay */}
              {autocompleteSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-9 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden divide-y divide-slate-100 max-h-36 overflow-y-auto">
                  {autocompleteSuggestions.map((ing, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        handleSelectSuggestion(ing);
                        setCurrentIngName("");
                        setCurrentIngAmount("");
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-orange-50/50 text-slate-700 transition-colors flex items-center justify-between font-medium cursor-pointer"
                    >
                      <span className="truncate">{ing.name}</span>
                      <span className="text-[10px] font-mono font-bold text-orange-500 shrink-0 bg-orange-50 px-1.5 py-0.5 rounded">
                        {ing.lastAmount}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="col-span-4">
              <input
                type="text"
                value={currentIngAmount}
                onChange={(e) => setCurrentIngAmount(e.target.value)}
                placeholder="e.g. 50g, 1, half"
                className="w-full bg-white border border-slate-200 focus:border-orange-400 rounded-xl px-2.5 py-1 text-xs text-center focus:outline-none placeholder-slate-400 font-mono h-8"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && currentIngName.trim()) {
                    e.preventDefault();
                    handleAddIngredient(currentIngName, currentIngAmount || "50g");
                  }
                }}
              />
            </div>
            <button
              type="button"
              disabled={!currentIngName.trim()}
              onClick={() => handleAddIngredient(currentIngName, currentIngAmount || "50g")}
              className={`col-span-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer h-8 ${
                currentIngName.trim()
                  ? "bg-orange-500 hover:bg-orange-600 text-white shadow-3xs active:scale-95"
                  : "bg-slate-100 text-slate-400 cursor-not-allowed"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live-Editable Grid of Active Ingredients */}
        {selectedIngredients.length > 0 && (
          <div className="space-y-1.5 pt-1.5 border-t border-slate-200/40">
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">
              Active Ingredients (Type to adjust amounts immediately):
            </span>
            <div className="space-y-1.5 max-h-[185px] overflow-y-auto pr-1">
              {selectedIngredients.map((ing, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1.5 bg-white border border-slate-150 py-1 px-1.5 rounded-lg text-xs"
                >
                  <input
                    type="text"
                    value={ing.name}
                    onChange={(e) => {
                      const updated = [...selectedIngredients];
                      updated[idx].name = e.target.value;
                      setSelectedIngredients(updated);
                    }}
                    className="w-1/2 bg-slate-50/40 hover:bg-slate-50 border border-slate-100 focus:border-orange-400 focus:bg-white rounded px-2 py-0.5 text-xs font-semibold text-slate-700 focus:outline-none transition-colors"
                  />
                  <input
                    type="text"
                    value={ing.amount}
                    onChange={(e) => {
                      const updated = [...selectedIngredients];
                      updated[idx].amount = e.target.value;
                      setSelectedIngredients(updated);
                    }}
                    className="w-1/3 bg-slate-50/40 hover:bg-slate-50 border border-slate-100 focus:border-orange-400 focus:bg-white rounded px-2 py-0.5 text-xs text-center font-mono font-bold text-orange-600 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIngredients(selectedIngredients.filter((_, i) => i !== idx));
                    }}
                    className="text-slate-450 hover:text-red-500 p-1 cursor-pointer ml-auto hover:bg-red-50/50 rounded transition-colors border-0 bg-transparent"
                    title="Remove ingredient"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div id="add_log_section_card" className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden transition-all duration-300">
      
      {/* Tab Switcher */}
      <div id="log_type_tab_container" className="flex border-b border-slate-100 bg-slate-50/50">
        <button
          onClick={() => setActiveTab("capture")}
          className={`flex-1 cursor-pointer py-3.5 px-4 text-center text-xs font-semibold border-b-2 transition-all duration-200 flex items-center justify-center gap-2 ${
            activeTab === "capture"
              ? "border-orange-500 text-orange-600 bg-white"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          }`}
        >
          <Brain className="w-4 h-4" />
          AI Food Analysis
        </button>
        <button
          onClick={() => setActiveTab("manual")}
          className={`flex-1 cursor-pointer py-3.5 px-4 text-center text-xs font-semibold border-b-2 transition-all duration-200 flex items-center justify-center gap-2 ${
            activeTab === "manual"
              ? "border-orange-500 text-orange-600 bg-white"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          }`}
        >
          <Plus className="w-4 h-4" />
          Manual Quick Add
        </button>
      </div>

      <div className="p-6">
        {/* Template loaded banner notification */}
        {isFromTemplate && (
          <div id="template_loaded_notification" className="mb-4 p-3.5 bg-orange-50/50 border border-orange-100 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-orange-850">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-orange-500 fill-orange-400/20 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-black text-orange-900 block sm:inline">Baseline Template Loaded!</span>{" "}
                <span className="font-medium text-slate-650">You can adjust ingredients, description, or quantities below then submit or re-analyze as today's item.</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsFromTemplate(false);
                handleResetAI();
                setManualName("");
                setManualCalories("");
                setManualWater("10");
                setManualNotes("");
              }}
              className="cursor-pointer text-[10px] font-bold text-orange-600 hover:text-white bg-white hover:bg-orange-500 border border-orange-200 hover:border-orange-500 px-3 py-1 rounded-xl shadow-3xs transition-all duration-150 active:scale-95 shrink-0 self-end sm:self-auto"
            >
              Reset Form
            </button>
          </div>
        )}

        {/* ======================= TABS CONTENT: AI ANALYSIS ======================= */}
        {activeTab === "capture" && (
          <div id="ai_capture_tab_content" className="space-y-4">
            
            {!activeAi.isReady && !aiResult && (
              <div className="bg-[#FFF9F5] border border-[#FFE8E0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#FFE8E0] flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-[#FF8E72]" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-extrabold text-[#3D3D3D]">
                      Bring Your Own AI Key
                    </p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Connect your Gemini, OpenAI, Claude, or Ollama key in Settings to analyze meal photos directly from your browser—or use <strong>Manual Quick Add</strong> offline anytime.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAiSettings}
                  className="cursor-pointer shrink-0 px-3.5 py-2 rounded-xl bg-[#FF8E72] hover:bg-[#ff7b5a] text-white text-xs font-extrabold shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Set Up AI Key</span>
                </button>
              </div>
            )}

            {!aiResult ? (
              <form onSubmit={handleAnalyzeAI} className="space-y-4">
                <div className="text-xs text-slate-500">
                  Provide an image or text description of infant cereals, purees, fruits, or formulas. {aiProviderLabel} will analyze the portion size, calories, and estimate the water content instantly.
                </div>

                {/* Image Upload Area */}
                <div
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-6 transition-all duration-250 flex flex-col items-center justify-center text-center relative ${
                    previewUrl 
                      ? "border-orange-300 bg-orange-50/10" 
                      : dragActive 
                      ? "border-orange-500 bg-orange-50" 
                      : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {previewUrl ? (
                    <div className="w-full max-w-xs relative group rounded-lg overflow-hidden border border-slate-100">
                      <img
                        src={previewUrl}
                        alt="Baby Food Preview"
                        className="w-full h-40 object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFile(null);
                          setPreviewUrl(null);
                          setAiResult(null);
                        }}
                        className="cursor-pointer absolute top-2 right-2 bg-slate-900/80 text-white rounded-full p-1.5 hover:bg-red-600 transition-colors duration-150"
                        title="Remove photo"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <div className="absolute bottom-0 inset-x-0 bg-slate-900/60 text-[10px] text-white py-1 px-2 font-medium">
                        {file?.name || "Uploaded Baby Food Image"}
                      </div>
                    </div>
                  ) : (
                    <div onClick={triggerFileInput} className="cursor-pointer flex flex-col items-center w-full py-2">
                      <div className="w-12 h-12 rounded-full bg-orange-100/80 flex items-center justify-center mb-3">
                        <Upload className="w-5 h-5 text-orange-500" />
                      </div>
                      <p className="text-xs font-semibold text-slate-700">
                        Drag and drop baby food picture or <span className="text-orange-600 underline">browse</span>
                      </p>
                      <p className="text-[10px] text-slate-400 mt-1">
                        Any photo of puree package, bowl, or milk is accepted (MIME types: JPG, PNG, WEBP)
                      </p>
                    </div>
                  )}
                </div>

                {/* Context / Supplemental description description fields */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    Supplemental Portions Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={textDescription}
                    onChange={(e) => setTextDescription(e.target.value)}
                    placeholder="e.g. 'home cooked lunch', 'finishing the leftover bowl from yesterday', or additional specific instructions"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 placeholder-slate-400 transition-colors duration-150 bg-slate-50/30"
                  />
                  {!file && selectedIngredients.length === 0 && (
                    <p className="text-[10px] text-slate-400">
                      * If you don't have an image, you can add ingredients below or type details to have AI compute content.
                    </p>
                  )}
                </div>

                {/* Structured Ingredients Editor Panel */}
                {renderIngredientsEditor()}

                {/* Analysis Error Reporting */}
                {analysisError && (
                  <div className="flex items-start gap-2.5 bg-red-50 border border-red-100 rounded-xl p-3 text-red-600">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold">Nutritional estimate failed</p>
                      <p className="text-[10px] mt-0.5 leading-relaxed">{analysisError}</p>
                    </div>
                  </div>
                )}

                {/* Submit button Trigger */}
                <button
                  type="submit"
                  disabled={isAnalyzing || (!file && !textDescription.trim() && selectedIngredients.length === 0)}
                  className={`w-full cursor-pointer py-2.5 rounded-xl text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 ${
                    isAnalyzing
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : "bg-orange-600 hover:bg-orange-700 text-white shadow-xs active:scale-[0.99]"
                  }`}
                >
                  {isAnalyzing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />
                      {aiProviderLabel} Pediatric Nutritionist analyzing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-orange-200" />
                      Analyze Baby Food with AI
                    </>
                  )}
                </button>
              </form>
            ) : (
              /* AI SUCCESS RESULT REVIEW SCREEN */
              <div id="ai_results_dialog" className="space-y-4">
                <div className="bg-orange-50 border border-orange-100/50 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="bg-orange-100 text-orange-700 text-[10px] font-bold px-2 rounded-md py-0.5 flex items-center gap-1 uppercase tracking-wider">
                      <Sparkles className="w-3 h-3" />
                      AI Analysis Complete
                    </div>
                    <div className="text-xs font-semibold text-slate-500">
                      Confidence: <span className={`${aiResult.confidence >= 0.85 ? "text-green-600" : "text-amber-600"}`}>{Math.round(aiResult.confidence * 100)}%</span>
                    </div>
                  </div>

                  {/* Estimated parameters */}
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={aiResult.foodName}
                      onChange={(e) => setAiResult({ ...aiResult, foodName: e.target.value })}
                      className="text-lg font-bold text-slate-800 bg-white border border-slate-200 hover:border-slate-300 focus:border-orange-500 rounded-lg px-2.5 py-1 w-full focus:outline-none transition-colors"
                      placeholder="Food Name"
                    />
                  </div>

                  {/* Micro macronutrients grid editing */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white border border-slate-150 p-2.5 rounded-lg flex flex-col">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Estimated Calories</span>
                      <div className="flex items-center gap-1 mt-1">
                        <input
                          type="number"
                          value={aiResult.calories}
                          onChange={(e) => setAiResult({ ...aiResult, calories: parseInt(e.target.value) || 0 })}
                          className="font-bold text-slate-800 w-16 text-sm border-b border-slate-200 focus:border-orange-500 focus:outline-none focus:ring-0 py-0"
                        />
                        <span className="text-xs text-slate-500 font-medium">kcal</span>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-150 p-2.5 rounded-lg flex flex-col">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Estimated Fluid/Water</span>
                      <div className="flex items-center gap-1 mt-1">
                        <input
                          type="number"
                          value={aiResult.waterMl}
                          onChange={(e) => setAiResult({ ...aiResult, waterMl: parseInt(e.target.value) || 0 })}
                          className="font-bold text-slate-800 w-16 text-sm border-b border-slate-200 focus:border-sky-500 focus:outline-none py-0"
                        />
                        <span className="text-xs text-slate-500 font-medium">ml</span>
                      </div>
                    </div>
                  </div>

                  {/* Macros removed */}

                  {/* Feeding and Safety Tip Text Box */}
                  <div className="bg-white/80 border border-amber-100 rounded-lg p-3 text-slate-700 text-xs leading-relaxed space-y-1">
                    <div className="font-semibold text-amber-800 flex items-center gap-1 text-[11px] uppercase tracking-wide">
                      <Sparkles className="w-3.5 h-3.5" />
                      Safety, Allergens, & Feeding Guidelines
                    </div>
                    <div>{aiResult.description}</div>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={handleResetAI}
                    className="flex-1 cursor-pointer py-2 px-3 bg-slate-100 hover:bg-slate-200/80 text-slate-600 rounded-xl text-xs font-semibold text-center transition-colors"
                  >
                    Discard & Retry
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitAIResult}
                    className="flex-1 cursor-pointer py-2 px-3 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1 shadow-sm transition-all duration-150 active:scale-[0.98]"
                  >
                    <Check className="w-4 h-4" />
                    Commit and Log
                  </button>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ======================= TABS CONTENT: MANUAL QUICK ADD ======================= */}
        {activeTab === "manual" && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-600">Baby Food or Drink Name</label>
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="e.g. Mashed squash, Rice cereal, Prepared formula"
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Energy (kcal)</label>
                <input
                  type="number"
                  min="0"
                  value={manualCalories}
                  onChange={(e) => setManualCalories(e.target.value)}
                  placeholder="e.g. 80"
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Water in fluid portions (ml)</label>
                <input
                  type="number"
                  min="0"
                  value={manualWater}
                  onChange={(e) => setManualWater(e.target.value)}
                  placeholder="e.g. 150"
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all"
                />
              </div>

              {/* Macros removed */}

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-slate-600">Feeding prep notes or observations (Optional)</label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="e.g. 'Enjoyed and finished!', 'First solid attempt, spat out slightly'"
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all"
                />
              </div>

              {/* Structured Ingredients Editor Panel */}
              <div className="sm:col-span-2">
                {renderIngredientsEditor()}
              </div>

            </div>

            <button
              type="submit"
              className="w-full cursor-pointer py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1 active:scale-[0.99]"
            >
              <Plus className="w-4 h-4" />
              Add Manual Log Entry
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
