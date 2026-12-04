import { useState, useEffect, useRef, ChangeEvent, ReactNode, FormEvent } from "react";
import { 
  Baby, 
  Settings2, 
  Trash2, 
  Droplet, 
  Flame, 
  Sparkles, 
  Plus, 
  ChevronRight, 
  ChevronLeft,
  Calendar, 
  X, 
  Trophy, 
  Heart,
  Scale,
  Edit2,
  MessageSquare,
  Send,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Copy,
  FileText,
  Cloud,
  Download,
  Upload,
  Share2,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from "lucide-react";
import { motion } from "motion/react";
import { LogEntry, NutritionalGoal, SpeedLogItem } from "./types";
import LogEntryForm from "./components/LogEntryForm";
import TrendChart from "./components/TrendChart";
// @ts-ignore
import babyIcon from "./assets/images/baby_app_icon_1781340865359.jpg";

// Seed data to give initial visual delight to the UI and trend charts out-of-the-box
const SEED_ENTRIES = (): LogEntry[] => {
  const list: LogEntry[] = [];
  const baseDate = new Date();

  // Helper to generate ISO date strings offset by days
  const getOffsetDate = (daysAgo: number, timeStr: string) => {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - daysAgo);
    const [hrs, mins] = timeStr.split(":").map(Number);
    d.setHours(hrs, mins, 0, 0);
    return d.toISOString();
  };

  return [
    {
      id: "seed-1",
      timestamp: getOffsetDate(0, "12:30"),
      foodName: "Apple & Oat Puree",
      calories: 140,
      waterMl: 45,
      confidence: 0.95,
      source: "capture",
      notes: "High content in dietary fibers. Soft texture, suitable for 6+ months. Highly accepted.",
    },
    {
      id: "seed-2",
      timestamp: getOffsetDate(0, "08:15"),
      foodName: "Infant Formula Bottle",
      calories: 160,
      waterMl: 150,
      source: "manual",
      notes: "Formula blend rich in DHA and key calcium nutrients.",
    },
    {
      id: "seed-3",
      timestamp: getOffsetDate(1, "13:10"),
      foodName: "Mashed Organic Sweet Potato",
      calories: 195,
      waterMl: 60,
      confidence: 0.92,
      source: "capture",
      notes: "Naturally sweet and packed with Vitamin A. Prepared with 1 tbsp breastmilk.",
    },
    {
      id: "seed-4",
      timestamp: getOffsetDate(1, "18:45"),
      foodName: "Hydration water sips",
      calories: 0,
      waterMl: 120,
      source: "manual",
      notes: "Hydration sips during park stroll.",
    },
    {
      id: "seed-5",
      timestamp: getOffsetDate(2, "11:00"),
      foodName: "Creamy Rice Cereal with Berries",
      calories: 210,
      waterMl: 80,
      source: "capture",
      confidence: 0.88,
      notes: "Mixed berries mashed into warm rice cereal.",
    },
    {
      id: "seed-6",
      timestamp: getOffsetDate(2, "19:15"),
      foodName: "Before-bed breastmilk feed",
      calories: 150,
      waterMl: 140,
      source: "manual",
    },
    {
      id: "seed-7",
      timestamp: getOffsetDate(3, "09:30"),
      foodName: "Avocado & Banana Mash",
      calories: 175,
      waterMl: 55,
      confidence: 0.91,
      source: "capture",
      notes: "Healthy monounsaturated fats. High acceptance velocity.",
    },
    {
      id: "seed-8",
      timestamp: getOffsetDate(3, "15:00"),
      foodName: "Fresh Filtered Water Bottle",
      calories: 0,
      waterMl: 110,
      source: "manual",
    },
    {
      id: "seed-9",
      timestamp: getOffsetDate(4, "12:00"),
      foodName: "Broccoli & Carrot Steamed Bits",
      calories: 95,
      waterMl: 35,
      confidence: 0.94,
      source: "capture",
      notes: "Rich in fiber and beta-carotene.",
    },
    {
      id: "seed-10",
      timestamp: getOffsetDate(4, "16:30"),
      foodName: "Infant Formula Blend",
      calories: 160,
      waterMl: 150,
      source: "manual",
    }
  ];
};

const DEFAULT_GOAL: NutritionalGoal = {
  calories: 750,
  waterMl: 600,
};

const DEFAULT_SPEED_LOG_ITEMS: SpeedLogItem[] = [
  {
    id: "speed-1",
    name: "Quick Water Sips",
    calories: 0,
    waterMl: 10,
    notes: "Quick hydration logging shortcut.",
    icon: "droplet"
  },
  {
    id: "speed-2",
    name: "Large Water Bottle",
    calories: 0,
    waterMl: 100,
    notes: "Hydration sip session.",
    icon: "plus"
  },
  {
    id: "speed-3",
    name: "Prepared Formula Bottle",
    calories: 140,
    waterMl: 120,
    notes: "Formula meal with iron & calcium guidelines.",
    icon: "bottle"
  }
];

const getLocalDateString = (dateInput: string | Date | number): string => {
  const d = new Date(dateInput);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function App() {
  // Passcode authentication states
  const [isVerified, setIsVerified] = useState<boolean | null>(null);
  const [passcodeInput, setPasscodeInput] = useState<string>("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [showPasscode, setShowPasscode] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  useEffect(() => {
    const checkPasscode = async () => {
      // 1. Check URL query params first
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get("code") || params.get("passcode") || params.get("pass");

      if (urlCode) {
        setIsVerifying(true);
        try {
          const res = await fetch("/api/verify-passcode", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ passcode: urlCode })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            localStorage.setItem("tinytummy_stored_passcode", urlCode);
            setIsVerified(true);
            
            // Clean up the URL query parameters so the secret is not exposed in the address bar
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, document.title, cleanUrl);
            return;
          } else {
            setPasscodeError(data.error || "The URL passcode was invalid.");
          }
        } catch (e) {
          console.error("URL authentication error", e);
        } finally {
          setIsVerifying(false);
        }
      }

      // 2. Check localstorage if no URL code or if it failed
      const stored = localStorage.getItem("tinytummy_stored_passcode");
      if (stored) {
        // Optimistically restore session so offline mode or Cloud Run cold start doesn't lock user out
        setIsVerified(true);

        // Verify in the background against server
        try {
          const res = await fetch("/api/verify-passcode", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ passcode: stored })
          });
          
          if (res.ok) {
            // Successfully verified
            return;
          } else if (res.status === 401) {
            // ONLY remove stored passcode if the server explicitly rejected it with 401 (e.g. passcode changed)
            localStorage.removeItem("tinytummy_stored_passcode");
            setIsVerified(false);
            setPasscodeError("Passcode has been updated. Please enter the current passcode.");
          }
          // Note: If status is 500/502/503/504 (Cloud Run cold start or transient spike),
          // DO NOT delete the stored passcode! Keep the user verified.
        } catch (e) {
          // Network offline / connection glitch: keep user verified with their stored passcode
          console.warn("Could not reach passcode verification server (offline or server waking up). Keeping session active.", e);
        }
        return;
      }

      // If we got here and there is no stored passcode, lock screen is shown
      setIsVerified(false);
    };

    checkPasscode();
  }, []);

  const handleVerifyManual = async (e: FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) {
      setPasscodeError("Please enter a passcode.");
      return;
    }

    setIsVerifying(true);
    setPasscodeError(null);

    let attempts = 0;
    const maxAttempts = 2;

    while (attempts < maxAttempts) {
      attempts++;
      try {
        const res = await fetch("/api/verify-passcode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passcode: passcodeInput })
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
          localStorage.setItem("tinytummy_stored_passcode", passcodeInput.trim());
          setIsVerified(true);
          setIsVerifying(false);
          return;
        } else if (res.status === 401 || res.status === 400) {
          setPasscodeError(data.error || "Incorrect passcode. Please try again.");
          setIsVerifying(false);
          return;
        } else if (attempts < maxAttempts) {
          // Wait 1.5s for cold start container boot and retry once
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        } else {
          setPasscodeError("Server is still waking up. Please wait a moment and try again.");
          setIsVerifying(false);
          return;
        }
      } catch (err: any) {
        if (attempts < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        console.error(err);
        setPasscodeError("Server connection failed. Please check your connection and try again.");
        setIsVerifying(false);
        return;
      }
    }

    setIsVerifying(false);
  };

  // Baby profile metadata state
  const [babyName, setBabyName] = useState<string>(() => {
    return localStorage.getItem("baby_name") || "";
  });
  const [babyBirthday, setBabyBirthday] = useState<string>(() => {
    return localStorage.getItem("baby_birthday") || "";
  });
  const [babySex, setBabySex] = useState<string>(() => {
    return localStorage.getItem("baby_sex") || "";
  });

  // Temporary states for first-time profile setup dialog onboarding
  const [tempName, setTempName] = useState<string>("");
  const [tempBirthday, setTempBirthday] = useState<string>("");
  const [tempSex, setTempSex] = useState<string>("");
  const [setupError, setSetupError] = useState<string | null>(null);

  // Goal targets state
  const [goal, setGoal] = useState<NutritionalGoal>(() => {
    const saved = localStorage.getItem("nutrition_goals");
    return saved ? JSON.parse(saved) : DEFAULT_GOAL;
  });

  // Tracked items entries
  const [entries, setEntries] = useState<LogEntry[]>(() => {
    const saved = localStorage.getItem("baby_nutrition_logs");
    return saved ? JSON.parse(saved) : SEED_ENTRIES();
  });

  // Customizable speed log items
  const [speedLogItems, setSpeedLogItems] = useState<SpeedLogItem[]>(() => {
    try {
      const saved = localStorage.getItem("tinytummy_speed_log_shortcuts_v2");
      return saved ? JSON.parse(saved) : DEFAULT_SPEED_LOG_ITEMS;
    } catch (_) {
      return DEFAULT_SPEED_LOG_ITEMS;
    }
  });

  const handleAddShortcutItem = () => {
    const newItem: SpeedLogItem = {
      id: `speed-${Date.now()}`,
      name: "New Shortcut",
      calories: 0,
      waterMl: 10,
      notes: "Quick hydration/feed shortcut.",
      icon: "droplet"
    };
    setSpeedLogItems([...speedLogItems, newItem]);
  };

  const handleRemoveShortcutItem = (id: string) => {
    setSpeedLogItems(speedLogItems.filter(item => item.id !== id));
  };

  // Toggle customizer UI
  const [isCustomizingShortcuts, setIsCustomizingShortcuts] = useState<boolean>(false);

  // Selected day selector state (defaults to current today)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return getLocalDateString(new Date());
  });

  // Track entry ID that is about to be deleted
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Non-blocking states to clear data safely without blocking confirm alerts in sandboxed preview iframe
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmClearDay, setConfirmClearDay] = useState(false);

  // Modals / Panels
  const [showSettings, setShowSettings] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);

  // Expanded and editing states
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [templateEntry, setTemplateEntry] = useState<LogEntry | null>(null);
  const [editForm, setEditForm] = useState<{
    foodName: string;
    calories: number;
    waterMl: number;
    timestamp: string;
    notes: string;
  } | null>(null);

  // Conversational states
  const [chatMessages, setChatMessages] = useState<Record<string, Array<{ role: "user" | "assistant"; content: string }>>>(() => {
    try {
      const saved = localStorage.getItem("baby_nutrition_chats");
      return saved ? JSON.parse(saved) : {};
    } catch (_) {
      return {};
    }
  });
  const [aiAsking, setAiAsking] = useState<string | null>(null);
  const [customQuestionInput, setCustomQuestionInput] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyToClipboard = (text?: string, visualId?: string) => {
    if (!text || !visualId) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(visualId);
      setTimeout(() => setCopiedId(null), 2000);
    }).catch(err => {
      console.error("Clipboard copy failed: ", err);
    });
  };

  // Sync chats to LocalStorage
  useEffect(() => {
    localStorage.setItem("baby_nutrition_chats", JSON.stringify(chatMessages));
  }, [chatMessages]);

  // Backup & Restore states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    data: any;
    fileName: string;
    entryCount: number;
    babyName: string;
    date: string;
  } | null>(null);
  const [copiedBackup, setCopiedBackup] = useState<boolean>(false);

  const getLocalDatetimeLocal = (isoString: string) => {
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "";
      const localTime = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      return localTime.toISOString().slice(0, 16);
    } catch (_) {
      return "";
    }
  };

  const startEditing = (item: LogEntry) => {
    setEditingId(item.id);
    setEditForm({
      foodName: item.foodName,
      calories: item.calories,
      waterMl: item.waterMl,
      timestamp: getLocalDatetimeLocal(item.timestamp),
      notes: item.notes || ""
    });
  };

  const handleSaveEdit = (id: string) => {
    if (!editForm) return;
    setEntries((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            foodName: editForm.foodName,
            calories: Number(editForm.calories) || 0,
            waterMl: Number(editForm.waterMl) || 0,
            timestamp: new Date(editForm.timestamp).toISOString(),
            notes: editForm.notes
          };
        }
        return item;
      })
    );
    setEditingId(null);
    setEditForm(null);
  };

  const handleAskAiAboutFood = async (item: LogEntry, customQuestion?: string) => {
    const question = customQuestion?.trim() || (customQuestionInput[item.id] || "").trim();
    if (!question) return;

    setAiAsking(item.id);

    // Initial messages if doesn't exist
    const currentChat = chatMessages[item.id] || [];
    const updatedChat = [...currentChat, { role: "user" as const, content: question }];
    
    // Optimistic update
    setChatMessages(prev => ({
      ...prev,
      [item.id]: updatedChat
    }));
    
    // Clear the question input box
    setCustomQuestionInput(prev => ({
      ...prev,
      [item.id]: ""
    }));

    try {
      const response = await fetch("/api/gemini/food-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          foodName: item.foodName,
          originalNotes: item.notes,
          question: question,
          history: currentChat,
          babyName: babyName,
          babyAge: calculateAge(babyBirthday),
          babySex: babySex,
        })
      });

      if (!response.ok) {
        throw new Error("Failed to get response from pediatric specialist AI.");
      }

      const data = await response.json();
      if (data.text) {
        setChatMessages(prev => ({
          ...prev,
          [item.id]: [...updatedChat, { role: "assistant" as const, content: data.text }]
        }));
      }
    } catch (err: any) {
      console.error(err);
      setChatMessages(prev => ({
        ...prev,
        [item.id]: [...updatedChat, { role: "assistant" as const, content: `⚠️ **Error calling pediatric specialist AI:** ${err.message || "Please check your dev environment and try again."}` }]
      }));
    } finally {
      setAiAsking(null);
    }
  };

  // Lightweight standalone Markdown formatter
  const renderMarkdownSimple = (text: string) => {
    if (!text) return null;
    
    const lines = text.split("\n");
    return lines.map((line, idx) => {
      let content: ReactNode = line;
      
      const isBullet = line.trim().startsWith("- ") || line.trim().startsWith("* ");
      const isHeader3 = line.trim().startsWith("### ");
      const isHeader2 = line.trim().startsWith("## ");
      
      let cleanLine = line;
      if (isBullet) {
        cleanLine = line.trim().replace(/^[-*]\s+/, "");
      } else if (isHeader3) {
        cleanLine = line.trim().replace(/^###\s+/, "");
      } else if (isHeader2) {
        cleanLine = line.trim().replace(/^##\s+/, "");
      }
      
      const boldRegex = /\*\*(.*?)\*\*/g;
      const parts = [];
      let lastIndex = 0;
      let match;
      
      while ((match = boldRegex.exec(cleanLine)) !== null) {
        if (match.index > lastIndex) {
          parts.push(cleanLine.substring(lastIndex, match.index));
        }
        parts.push(<strong key={match.index} className="font-extrabold text-slate-800">{match[1]}</strong>);
        lastIndex = boldRegex.lastIndex;
      }
      if (lastIndex < cleanLine.length) {
        parts.push(cleanLine.substring(lastIndex));
      }
      
      if (parts.length > 0) {
        content = parts;
      } else if (cleanLine === "") {
        return <div key={idx} className="h-2"></div>;
      }
      
      if (isBullet) {
        return (
          <li key={idx} className="ml-4 list-disc pl-1 text-[11px] leading-relaxed text-[#5C5C5C] mb-1">
            {content}
          </li>
        );
      }
      
      if (isHeader3) {
        return (
          <h4 key={idx} className="text-[11px] font-black text-[#3D3D3D] mt-2 mb-1">
            {content}
          </h4>
        );
      }

      if (isHeader2) {
        return (
          <h3 key={idx} className="text-xs font-black text-[#3D3D3D] mt-2.5 mb-1 bg-amber-50 px-1 py-0.5 rounded italic">
            {content}
          </h3>
        );
      }
      
      return (
        <p key={idx} className="text-[11px] leading-relaxed text-[#5D5D5D] mb-1">
          {content}
        </p>
      );
    });
  };

  // Sync edits to LocalStorage
  useEffect(() => {
    localStorage.setItem("baby_name", babyName);
  }, [babyName]);

  useEffect(() => {
    localStorage.setItem("baby_birthday", babyBirthday);
  }, [babyBirthday]);

  useEffect(() => {
    localStorage.setItem("baby_sex", babySex);
  }, [babySex]);

  useEffect(() => {
    localStorage.setItem("nutrition_goals", JSON.stringify(goal));
  }, [goal]);

  useEffect(() => {
    localStorage.setItem("baby_nutrition_logs", JSON.stringify(entries));
  }, [entries]);

  useEffect(() => {
    localStorage.setItem("tinytummy_speed_log_shortcuts_v2", JSON.stringify(speedLogItems));
  }, [speedLogItems]);

  useEffect(() => {
    if (!showSettings) {
      setConfirmClearAll(false);
      setConfirmClearDay(false);
    }
  }, [showSettings]);

  // Dynamic baby age calculator from birthday date string
  const calculateAge = (bdayStr: string): string => {
    if (!bdayStr) return "N/A";
    try {
      const [year, month, day] = bdayStr.split("-").map(Number);
      const birthDate = new Date(year, month - 1, day);
      const today = new Date();
      
      let years = today.getFullYear() - birthDate.getFullYear();
      let months = today.getMonth() - birthDate.getMonth();
      let daysDiff = today.getDate() - birthDate.getDate();
      
      if (daysDiff < 0) {
        months -= 1;
        const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
        daysDiff += prevMonth.getDate();
      }
      if (months < 0) {
        years -= 1;
        months += 12;
      }
      
      const totalMonths = years * 12 + months;
      if (totalMonths === 0) {
        return `${daysDiff} Days`;
      } else if (daysDiff === 0) {
        return `${totalMonths} Months`;
      } else {
        return `${totalMonths}m ${daysDiff}d`;
      }
    } catch (_) {
      return "N/A";
    }
  };

  // Compute stats of SELECTED DAY
  const todayDateStr = getLocalDateString(new Date());

  const todayEntries = entries.filter((e) => {
    try {
      const itemDateStr = getLocalDateString(e.timestamp);
      return itemDateStr === selectedDate;
    } catch (_) {
      return false;
    }
  });

  const todayCalories = todayEntries.reduce((sum, e) => sum + e.calories, 0);
  const todayWater = todayEntries.reduce((sum, e) => sum + e.waterMl, 0);

  // Compute a comprehensive infant nutrition balance score from calories & water
  const computeNutritionScore = () => {
    if (todayEntries.length === 0) return 0;
    
    // Performance factors on 2 pillars: calories & fluid/water
    const cFact = Math.min(100, (todayCalories / (goal.calories || 1)) * 100);
    const wFact = Math.min(100, (todayWater / (goal.waterMl || 1)) * 100);

    const averagePillar = (cFact + wFact) / 2;
    // Boost score slightly if they have logged diverse source types
    const diversityBonus = todayEntries.length > 1 ? 8 : 0;
    return Math.min(100, Math.round(averagePillar + diversityBonus));
  };

  const nutritionScore = computeNutritionScore();

  // Handlers
  const handleAddEntry = (newEntry: Omit<LogEntry, "id" | "timestamp">) => {
    const now = new Date();
    try {
      const [year, month, day] = selectedDate.split("-").map(Number);
      now.setFullYear(year, month - 1, day);
    } catch (_) {
      // fallback
    }
    const completeEntry: LogEntry = {
      ...newEntry,
      id: "log_" + Math.random().toString(36).substr(2, 9),
      timestamp: now.toISOString(),
    };
    setEntries((prev) => [completeEntry, ...prev]);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (deletingId === id) {
      setDeletingId(null);
    }
  };

  const handleDuplicateToToday = (item: LogEntry) => {
    const now = new Date();
    const duplicated: LogEntry = {
      ...item,
      id: "log_" + Math.random().toString(36).substr(2, 9),
      timestamp: now.toISOString(),
    };
    setEntries((prev) => [duplicated, ...prev]);
    
    // Switch the active view to today's date so the duplicated log is visible instantly
    setSelectedDate(todayDateStr);
    
    // Smooth scroll the user to the log feed container
    setTimeout(() => {
      document.getElementById("recent_logs_card")?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleShiftDate = (daysCount: number) => {
    try {
      const [year, month, day] = selectedDate.split("-").map(Number);
      const d = new Date(year, month - 1, day);
      d.setDate(d.getDate() + daysCount);
      setSelectedDate(getLocalDateString(d));
    } catch (_) {
      // fallback
    }
  };

  const handleClearAllData = () => {
    setEntries([]);
    setBabyName("");
    setBabyBirthday("");
    setBabySex("");
    localStorage.removeItem("baby_name");
    localStorage.removeItem("baby_birthday");
    localStorage.removeItem("baby_sex");
    setConfirmClearAll(false);
    setShowSettings(false);
  };

  const handleClearSelectedDayData = () => {
    setEntries((prev) => 
      prev.filter((e) => {
        try {
          return getLocalDateString(e.timestamp) !== selectedDate;
        } catch (_) {
          return true; // keep if timestamp is invalid/unparseable to be safe
        }
      })
    );
    setConfirmClearDay(false);
  };

  // Generate complete backup payload for export/iCloud storage
  const generateBackupPayload = () => {
    return {
      version: 1,
      appName: "TinyTummy",
      exportedAt: new Date().toISOString(),
      babyProfile: {
        name: babyName,
        birthday: babyBirthday,
        sex: babySex,
      },
      goals: goal,
      speedLogItems: speedLogItems,
      entries: entries,
      chatMessages: chatMessages,
    };
  };

  const handleExportBackup = async () => {
    try {
      const backupData = generateBackupPayload();
      const safeBaby = babyName ? babyName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' : '';
      const dateStr = getLocalDateString(new Date());
      const fileName = `tinytummy_backup_${safeBaby}${dateStr}.json`;
      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });

      // 1. Try iOS Web Share API (native iOS Share Sheet -> "Save to Files" directly into iCloud Drive, or AirDrop to spouse)
      if (typeof navigator !== "undefined" && navigator.share && navigator.canShare) {
        try {
          const file = new File([blob], fileName, { type: "application/json" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: "TinyTummy Baby Nutrition Backup",
              text: `Backup of ${babyName || "baby"}'s food & water intake logs (${entries.length} items). Save to iCloud Drive or AirDrop to your spouse.`,
            });
            setBackupStatus({
              type: "success",
              message: "Backup shared! Save to iCloud Drive via 'Save to Files' or AirDrop to family.",
            });
            setTimeout(() => setBackupStatus(null), 5000);
            return;
          }
        } catch (shareErr: any) {
          if (shareErr.name === "AbortError") {
            return; // Dismissed share sheet
          }
          console.warn("Share sheet unavailable, using download fallback:", shareErr);
        }
      }

      // 2. Download file fallback (In Safari on iOS/Mac, saves directly to iCloud Drive / Downloads)
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setBackupStatus({
        type: "success",
        message: `Saved "${fileName}"! In Safari on iPhone, tap 'Save to Files' to store it directly in iCloud Drive.`,
      });
      setTimeout(() => setBackupStatus(null), 6000);
    } catch (err: any) {
      console.error("Backup export error:", err);
      setBackupStatus({
        type: "error",
        message: `Backup failed: ${err.message || "Unknown error"}`,
      });
      setTimeout(() => setBackupStatus(null), 5000);
    }
  };

  const handleCopyBackupData = () => {
    try {
      const backupData = generateBackupPayload();
      const jsonStr = JSON.stringify(backupData, null, 2);
      navigator.clipboard.writeText(jsonStr).then(() => {
        setCopiedBackup(true);
        setBackupStatus({
          type: "success",
          message: "Full backup JSON copied to clipboard! You can paste it into Apple Notes (synced with iCloud) or send via iMessage.",
        });
        setTimeout(() => {
          setCopiedBackup(false);
          setBackupStatus(null);
        }, 5000);
      });
    } catch (err: any) {
      setBackupStatus({
        type: "error",
        message: "Failed to copy backup to clipboard.",
      });
      setTimeout(() => setBackupStatus(null), 4000);
    }
  };

  const handleRestoreFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        // Validation check
        const hasEntries = Array.isArray(parsed.entries);
        const hasBaby = !!parsed.babyProfile;
        const hasGoals = !!parsed.goals;

        if (!hasEntries && !hasBaby && !hasGoals) {
          throw new Error("Invalid format. The selected file is not a valid TinyTummy backup JSON.");
        }

        const count = hasEntries ? parsed.entries.length : 0;
        const bName = parsed.babyProfile?.name || babyName || "Baby";
        let dateLabel = "Recent";
        if (parsed.exportedAt) {
          try {
            dateLabel = new Date(parsed.exportedAt).toLocaleDateString();
          } catch (_) {}
        }

        setPendingRestore({
          data: parsed,
          fileName: file.name,
          entryCount: count,
          babyName: bName,
          date: dateLabel,
        });
      } catch (err: any) {
        setBackupStatus({
          type: "error",
          message: `Could not read backup file: ${err.message || "Invalid JSON"}`,
        });
        setTimeout(() => setBackupStatus(null), 5000);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleConfirmRestore = (mode: "replace" | "merge") => {
    if (!pendingRestore) return;
    const { data } = pendingRestore;

    try {
      if (mode === "replace") {
        if (Array.isArray(data.entries)) {
          setEntries(data.entries);
        }
        if (data.babyProfile) {
          if (data.babyProfile.name !== undefined) setBabyName(data.babyProfile.name);
          if (data.babyProfile.birthday !== undefined) setBabyBirthday(data.babyProfile.birthday);
          if (data.babyProfile.sex !== undefined) setBabySex(data.babyProfile.sex);
        }
        if (data.goals) {
          setGoal(data.goals);
        }
        if (Array.isArray(data.speedLogItems)) {
          setSpeedLogItems(data.speedLogItems);
        }
        if (data.chatMessages) {
          setChatMessages(data.chatMessages);
        }
        setBackupStatus({
          type: "success",
          message: `Successfully restored data from backup (${data.entries?.length || 0} entries restored).`,
        });
      } else {
        // Merge mode: retain existing entries, append new ones not existing by ID
        if (Array.isArray(data.entries)) {
          const currentIds = new Set(entries.map((e) => e.id));
          const newEntries = data.entries.filter((e: LogEntry) => !currentIds.has(e.id));
          setEntries((prev) => [...prev, ...newEntries]);
        }
        if (data.babyProfile) {
          if (!babyName && data.babyProfile.name) setBabyName(data.babyProfile.name);
          if (!babyBirthday && data.babyProfile.birthday) setBabyBirthday(data.babyProfile.birthday);
          if (!babySex && data.babyProfile.sex) setBabySex(data.babyProfile.sex);
        }
        if (data.goals && (!goal.calories || !goal.waterMl)) {
          setGoal(data.goals);
        }
        setBackupStatus({
          type: "success",
          message: `Successfully merged backup! Combined entries without duplicates.`,
        });
      }

      setPendingRestore(null);
      setTimeout(() => setBackupStatus(null), 5000);
    } catch (err: any) {
      setBackupStatus({
        type: "error",
        message: `Restore failed: ${err.message || "Unknown error"}`,
      });
      setTimeout(() => setBackupStatus(null), 5000);
    }
  };

  const formatDateFull = (dateStr: string) => {
    try {
      const [year, month, day] = dateStr.split("-").map(Number);
      const d = new Date(year, month - 1, day);
      return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    } catch (_) {
      return dateStr;
    }
  };

  const getWeekDays = (centerDateStr: string) => {
    const days = [];
    try {
      const [year, month, day] = centerDateStr.split("-").map(Number);
      const center = new Date(year, month - 1, day);
      for (let i = -3; i <= 3; i++) {
        const d = new Date(center);
        d.setDate(center.getDate() + i);
        days.push(d);
      }
    } catch (_) {
      const center = new Date();
      for (let i = -3; i <= 3; i++) {
        const d = new Date(center);
        d.setDate(center.getDate() + i);
        days.push(d);
      }
    }
    return days;
  };

  // Quick Addition Shortcuts for speedy workflows
  const handleQuickAddShortcut = (item: SpeedLogItem) => {
    handleAddEntry({
      foodName: item.name,
      calories: item.calories,
      waterMl: item.waterMl,
      source: "manual",
      notes: item.notes || "Quick logging shortcut.",
    });
  };

  // Format timestamps nicely
  const formatTime = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  };

  const formatDateShort = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Filter list of logs to show all logs for the currently selected date
  const filteredHistoryLogs = entries.filter((e) => {
    try {
      return getLocalDateString(e.timestamp) === selectedDate;
    } catch (_) {
      return false;
    }
  });

  // Guard loading screen
  if (isVerified === null) {
    return (
      <div className="min-h-screen w-full bg-[#FFF9F5] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-3xl overflow-hidden mb-4 animate-bounce border border-orange-200/40 shadow-md">
          <img src={babyIcon} alt="TinyTummy App Icon" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
        </div>
        <div className="flex items-center gap-2 text-slate-600 font-extrabold text-sm">
          <span className="w-2 h-2 rounded-full bg-[#FF8E72] animate-ping" />
          Securing TinyTummy Tracker...
        </div>
      </div>
    );
  }

  // Guard lock screen
  if (isVerified === false) {
    return (
      <div className="min-h-screen w-full bg-[#FFF9F5] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="bg-white rounded-[32px] max-w-sm w-full shadow-xl border border-[#FCE6BD] overflow-hidden p-6 sm:p-8 flex flex-col items-center gap-6"
        >
          {/* Lock Graphic */}
          <div className="w-16 h-16 bg-[#FFE8E0] rounded-2xl flex items-center justify-center shadow-md relative shrink-0">
            <Lock className="h-7 w-7 text-[#FF8E72]" />
            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-orange-100 rounded-full border-2 border-white flex items-center justify-center text-[10px]">
              🔒
            </div>
          </div>

          <div className="text-center space-y-1.5">
            <h1 className="text-2xl font-black text-[#3D3D3D] tracking-tight">
              TinyTummy Access
            </h1>
            <p className="text-xs text-[#8C8C8C] font-semibold">
              Please enter the passcode to access the logs and pediatric AI advice.
            </p>
          </div>

          <form onSubmit={handleVerifyManual} className="w-full space-y-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Enter Passcode
              </label>
              <div className="relative">
                <input
                  type={showPasscode ? "text" : "password"}
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    if (passcodeError) setPasscodeError(null);
                  }}
                  placeholder="••••••••"
                  autoFocus
                  disabled={isVerifying}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-4 pr-11 py-3 text-sm focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-850 placeholder-slate-300 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode(!showPasscode)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-650 transition-colors"
                  title={showPasscode ? "Hide Passcode" : "Show Passcode"}
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {passcodeError && (
              <motion.div 
                key={passcodeError}
                initial={{ x: -6, opacity: 0 }}
                animate={{ x: [0, -6, 6, -6, 6, 0], opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="p-3 bg-red-50 border border-red-100 rounded-2xl text-[11px] text-red-700 leading-relaxed font-semibold flex items-center gap-2"
              >
                <span>⚠️</span>
                <span>{passcodeError}</span>
              </motion.div>
            )}

            <button
              type="submit"
              disabled={isVerifying}
              className="cursor-pointer w-full py-3 px-4 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white font-extrabold rounded-2xl text-xs sm:text-sm tracking-wide shadow-md shadow-orange-500/10 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isVerifying ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Unlock Tracker</span>
                </>
              )}
            </button>
          </form>

          {/* Quick instructions block has been removed to keep the passcode page uncluttered and polished. */}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#FFF9F5] font-sans antialiased text-[#3D3D3D] p-4 sm:p-6 md:p-8 flex flex-col gap-6">
      
      {/* ================= HEADER SECTION ================= */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#FFE8E0]/40 pb-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-lg shadow-orange-500/10 shrink-0 transform hover:scale-105 transition-transform duration-200 border border-orange-100/30">
            <img src={babyIcon} alt="TinyTummy Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-[#3D3D3D] tracking-tight">
              TinyTummy
            </h1>
            <div className="text-xs text-[#8C8C8C] font-semibold mt-1.5 flex items-center flex-wrap gap-1.5">
              <span className="text-sm font-black text-[#3D3D3D]">{babyName || "Baby"}</span>
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-200"></span>
              <span>Age: <strong className="text-slate-700">{calculateAge(babyBirthday)}</strong></span>
              {babySex && (
                <>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-200"></span>
                  <span>Sex: <strong className="text-slate-700">{babySex === "M" ? "👦 M" : "👧 F"}</strong></span>
                </>
              )}
              <button
                onClick={() => {
                  setTempName(babyName);
                  setTempBirthday(babyBirthday);
                  setTempSex(babySex);
                  setShowEditProfile(true);
                }}
                className="cursor-pointer ml-1 p-1 bg-white hover:bg-[#FFF3EF] text-[#FF8E72] hover:text-[#ff7b5a] border border-[#FFE8E0] rounded-lg transition-all flex items-center justify-center gap-1 shadow-xs"
                title="Edit baby profile"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span className="text-[10px] font-extrabold px-0.5">Edit Profile</span>
              </button>
            </div>
          </div>
        </div>

        {/* Header CTA Buttons */}
        <div className="flex items-center gap-3.5 mt-2 sm:mt-0">
          <button
            onClick={() => setShowSettings(true)}
            id="settings_btn"
            className="cursor-pointer flex items-center gap-2 bg-white px-4 py-2.5 rounded-2xl border-2 border-[#FFE8E0] font-bold text-sm text-[#FF8E72] shadow-xs hover:bg-[#FFF1EE] active:scale-[0.98] transition-all"
          >
            <Settings2 className="w-4 h-4" />
            <span>Settings & Backup</span>
          </button>
        </div>
      </header>

      {/* ================= MULTI-DAY CALENDAR NAVIGATOR ================= */}
      <div id="day_selector_strip" className="bg-white rounded-[32px] p-5 border border-[#F2EDE9] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <button 
            onClick={() => handleShiftDate(-1)}
            className="cursor-pointer p-2 hover:bg-[#FFF9F5] border-2 border-[#FFE8E0] text-[#FF8E72] rounded-xl transition-all active:scale-95"
            title="Previous Day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          
          <div className="min-w-[150px]">
            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Viewing Nutrition for</div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-[#3D3D3D] text-sm">
                {formatDateFull(selectedDate)}
              </span>
              {selectedDate === todayDateStr && (
                <span className="text-[8px] bg-green-100 text-green-700 font-black px-1.5 py-0.2 rounded uppercase">Today</span>
              )}
            </div>
          </div>

          <button 
            onClick={() => handleShiftDate(1)}
            className="cursor-pointer p-2 hover:bg-[#FFF9F5] border-2 border-[#FFE8E0] text-[#FF8E72] rounded-xl transition-all active:scale-95"
            title="Next Day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Quick days tab list centered and styled */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none select-none">
          {getWeekDays(selectedDate).map((day) => {
            const dateStr = getLocalDateString(day);
            const isSelected = dateStr === selectedDate;
            const isToday = dateStr === todayDateStr;
            
            // Calculate total calories for this day to show a tiny gauge/indicator dot!
            const dayEntries = entries.filter((e) => {
              try {
                return getLocalDateString(e.timestamp) === dateStr;
              } catch (_) {
                return false;
              }
            });
            const dayCalories = dayEntries.reduce((sum, e) => sum + e.calories, 0);
            const dayWater = dayEntries.reduce((sum, e) => sum + e.waterMl, 0);

            const calPercent = Math.min(100, Math.round((dayCalories / (goal.calories || 1)) * 100));
            const waterPercent = Math.min(100, Math.round((dayWater / (goal.waterMl || 1)) * 100));

            return (
              <button
                key={dateStr}
                id={`day-btn-${dateStr}`}
                onClick={() => setSelectedDate(dateStr)}
                className={`cursor-pointer px-3.5 py-2.5 rounded-2xl flex flex-col items-center justify-between min-w-[58px] h-[82px] transition-all relative ${
                  isSelected 
                    ? "bg-[#FF8E72] text-white shadow-md shadow-orange-500/10 font-black" 
                    : "bg-[#FFF9F5] hover:bg-[#FFE8E0]/40 text-[#7C7C7C] font-semibold border border-[#FFE8E0]/40"
                }`}
              >
                <div className="flex flex-col items-center">
                  <span className="text-[8px] uppercase tracking-wider opacity-85">
                    {day.toLocaleDateString("en-US", { weekday: "short" })}
                  </span>
                  <span className="text-xs font-black mt-0.5">
                    {day.getDate()}
                  </span>
                </div>

                {/* Stacked micro bars for calorie (rose/coral) and fluid (sky/blue) goals */}
                <div className="w-full space-y-1 mt-1 px-0.5" id={`micro-bars-${dateStr}`}>
                  {/* Calorie bar */}
                  <div className={`h-1 w-full rounded-full overflow-hidden ${calPercent > 0 ? (isSelected ? "bg-white/30" : "bg-slate-200") : "bg-transparent"}`}>
                    {calPercent > 0 && (
                      <div 
                        className={`h-full rounded-full transition-all duration-300 ${
                          isSelected ? "bg-white" : "bg-[#FF8E72]"
                        }`}
                        style={{ width: `${calPercent}%` }}
                        title={`Calories: ${dayCalories} kcal (${calPercent}%)`}
                      />
                    )}
                  </div>

                  {/* Fluid bar */}
                  <div className={`h-1 w-full rounded-full overflow-hidden ${waterPercent > 0 ? (isSelected ? "bg-white/30" : "bg-blue-100") : "bg-transparent"}`}>
                    {waterPercent > 0 && (
                      <div 
                        className={`h-full rounded-full transition-all duration-300 ${
                          isSelected ? "bg-blue-100" : "bg-blue-500"
                        }`}
                        style={{ width: `${waterPercent}%` }}
                        title={`Fluids: ${dayWater} ml (${waterPercent}%)`}
                      />
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Direct Date picker input calendar */}
        <div className="flex items-center gap-2 self-start md:self-auto flex-wrap sm:flex-nowrap">
          <div className="relative">
            <input 
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedDate(e.target.value);
                  setConfirmClearDay(false);
                }
              }}
              className="cursor-pointer bg-[#FFF9F5] border border-[#FFE8E0] text-xs font-bold text-[#FF8E72] rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#FF8E72] hover:bg-[#FFFBF8]"
            />
          </div>
          {selectedDate !== todayDateStr && (
            <button
              onClick={() => {
                setSelectedDate(todayDateStr);
                setConfirmClearDay(false);
              }}
              className="cursor-pointer text-[9px] bg-[#FFF1EE] text-[#FF8E72] font-black px-2.5 py-2 border border-[#FFE8E0] rounded-xl uppercase hover:bg-[#FF8E72] hover:text-white transition-all shrink-0"
            >
              Today
            </button>
          )}

          {/* Inline Clear selected day logs option */}
          {confirmClearDay ? (
            <div className="flex items-center gap-1 bg-red-50 p-1 border border-red-200 rounded-xl transition-all shrink-0 animate-scale-up">
              <span className="text-[10px] text-red-700 font-extrabold px-1 select-none">Delete logs?</span>
              <button
                type="button"
                onClick={handleClearSelectedDayData}
                className="cursor-pointer text-[10px] bg-red-600 hover:bg-red-700 text-white font-black px-2 py-1 rounded-lg transition-colors"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearDay(false)}
                className="cursor-pointer text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold px-2 py-1 rounded-lg transition-colors"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmClearDay(true);
                setConfirmClearAll(false);
              }}
              className="cursor-pointer text-xs bg-amber-50 hover:bg-amber-100/80 text-amber-700 border border-amber-200/50 font-bold px-3 py-1.5 rounded-xl transition-all shrink-0 flex items-center gap-1"
              title={`Clear logs for ${formatDateFull(selectedDate)}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Day</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= SETTINGS OVERLAY / MODAL ================= */}
      {showSettings && (
        <div id="settings_modal" className="fixed inset-0 bg-[#3D3D3D]/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-[32px] max-w-md w-full shadow-2xl border border-[#FCE6BD] overflow-hidden transform scale-95 animate-scale-up">
            
            {/* Modal Header */}
            <div className="bg-[#FFFBF2] p-6 border-b border-[#FFE8E0] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-[#FF8E72]" />
                <h3 className="font-black text-lg text-[#3D3D3D] tracking-tight">Developmental Setup</h3>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                className="cursor-pointer p-1.5 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {/* Modal Form */}
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Goal parameters */}
              <h4 className="font-bold text-[#3D3D3D] text-xs uppercase tracking-widest text-[#FF8E72]">Infant Daily Targets</h4>
              
              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 block">Daily energy (kcal)</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={goal.calories}
                      onChange={(e) => setGoal({ ...goal, calories: parseInt(e.target.value) || 0 })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-10 py-2 text-xs focus:outline-none focus:border-[#FF8E72] font-mono text-slate-800 font-bold"
                    />
                    <span className="absolute right-3 top-2 text-[10px] text-slate-400 font-bold">kcal</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 block">Daily water (ml)</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={goal.waterMl}
                      onChange={(e) => setGoal({ ...goal, waterMl: parseInt(e.target.value) || 0 })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-8 py-2 text-xs focus:outline-none focus:border-[#039BE5] font-mono text-slate-800 font-bold"
                    />
                    <span className="absolute right-3 top-2 text-[10px] text-slate-400 font-bold">ml</span>
                  </div>
                </div>
              </div>

              {/* Informative notice */}
              <div className="p-3.5 bg-sky-50 border border-sky-100/50 rounded-2xl text-[11px] text-sky-800 leading-relaxed flex gap-2.5">
                <Sparkles className="w-4 h-4 shrink-0 text-sky-500 mt-0.5" />
                <span>
                  The Pediatric Academy suggests around <strong>700-900 kcal</strong> and <strong>600ml</strong> total liquids daily for infants aged 6 to 11 months. Check with your pediatrician for unique targets.
                </span>
              </div>

              {/* ================= iCLOUD & DATA BACKUP SECTION ================= */}
              <div id="settings_backup_zone" className="pt-4 border-t border-[#FFE8E0] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-sky-100 flex items-center justify-center">
                      <Cloud className="w-3.5 h-3.5 text-sky-600" />
                    </div>
                    <h4 className="font-bold text-[#3D3D3D] text-xs uppercase tracking-wider">iCloud & Local Backup</h4>
                  </div>
                  <span className="text-[10px] bg-sky-50 text-sky-600 px-2 py-0.5 rounded-full font-bold border border-sky-100">
                    {entries.length} meals tracked
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Export logs to <strong>iCloud Drive</strong> via the iOS Files app or AirDrop to your spouse. Restore anytime on any iPhone, iPad, or computer.
                </p>

                {/* Backup Status notification */}
                {backupStatus && (
                  <div className={`p-2.5 rounded-xl text-[11px] font-medium flex items-start gap-2 animate-fade-in ${
                    backupStatus.type === "success" 
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200" 
                      : backupStatus.type === "error" 
                      ? "bg-red-50 text-red-800 border border-red-200"
                      : "bg-sky-50 text-sky-800 border border-sky-200"
                  }`}>
                    {backupStatus.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-tight">{backupStatus.message}</span>
                  </div>
                )}

                {/* Pending Restore Choice Dialog */}
                {pendingRestore && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5 animate-fade-in">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                      <Upload className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Backup File: {pendingRestore.fileName}</span>
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      Contains <strong>{pendingRestore.entryCount} meals & logs</strong> for <strong>{pendingRestore.babyName}</strong> from {pendingRestore.date}. How would you like to restore?
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleConfirmRestore("merge")}
                        className="cursor-pointer text-xs bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-2 rounded-xl transition-colors flex-1 text-center shadow-xs"
                      >
                        Merge with Existing Logs
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmRestore("replace")}
                        className="cursor-pointer text-xs bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold px-3 py-2 rounded-xl transition-colors flex-1 text-center"
                      >
                        Replace Everything
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingRestore(null)}
                        className="cursor-pointer text-xs text-slate-500 hover:text-slate-700 px-2 py-1 text-center font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Hidden native file input for iCloud / Files picker */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleRestoreFileSelected}
                />

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="cursor-pointer flex items-center justify-center gap-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white py-2.5 px-3 rounded-xl font-bold text-xs shadow-xs transition-all active:scale-[0.98]"
                  >
                    <Cloud className="w-4 h-4 shrink-0" />
                    <span>Backup to iCloud</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 px-3 rounded-xl font-bold text-xs border border-slate-200 transition-all active:scale-[0.98]"
                  >
                    <Upload className="w-4 h-4 shrink-0 text-slate-600" />
                    <span>Restore Backup</span>
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleCopyBackupData}
                    className="cursor-pointer inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-800 font-medium transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    <span>{copiedBackup ? "Copied JSON to Clipboard!" : "Copy Backup to Clipboard"}</span>
                  </button>
                  <span className="text-[10px] text-slate-400 italic">JSON format</span>
                </div>
              </div>

              {/* Action Menu Zone: Reset / Clear Logs & Profiles */}
              <div id="settings_danger_zone" className="pt-4 border-t border-red-100 space-y-4">
                <div className="pt-1">
                  <h4 className="font-bold text-red-650 text-[11px] uppercase tracking-wider block mb-1">Wipe All Tracker Data</h4>
                  <p className="text-[10px] text-[#8C8C8C] mb-2 leading-relaxed">
                    Permanently delete all historical logs completely. Wipes name, birthday, and restarts with empty logs.
                  </p>

                  {confirmClearAll ? (
                    <div className="bg-red-50 p-2.5 rounded-xl border border-red-100 flex flex-col gap-2">
                      <span className="text-[9px] text-[#9F1313] font-black text-center uppercase tracking-wider">CRITICAL: Are you absolutely sure? This clears EVERYTHING!</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleClearAllData}
                          className="cursor-pointer text-[10px] bg-red-600 hover:bg-red-700 text-white font-black px-3 py-1.5 rounded-lg transition-colors flex-1 text-center"
                        >
                          Yes, Wipe All Data
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="cursor-pointer text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold px-3 py-1.5 rounded-lg transition-colors flex-1 text-center"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClearAll(true);
                        setConfirmClearDay(true); // show both confirmation forms or just reset state appropriately
                        // Let's actually set confirmClearDay to false so they don't both display at once
                        setConfirmClearDay(false);
                      }}
                      className="cursor-pointer w-full text-center text-xs bg-red-50 hover:bg-red-100 text-red-600 font-bold py-2.5 rounded-xl transition-all border border-red-200/50"
                    >
                      Wipe All Logs Clean
                    </button>
                  )}
                </div>
              </div>

            </div>

            {/* Modal Action CTA */}
            <div className="bg-[#FFFBF2] p-5 border-t border-[#FFE8E0] flex gap-3">
              <button
                onClick={() => setGoal(DEFAULT_GOAL)}
                className="cursor-pointer py-2.5 px-4 bg-slate-150 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-600 flex-1 transition-colors"
              >
                Reset Default
              </button>
              <button
                onClick={() => setShowSettings(false)}
                className="cursor-pointer py-2.5 px-4 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white rounded-xl text-xs font-black flex-1 text-center shadow-md shadow-orange-500/10 transition-colors"
              >
                Save Changes
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= MAIN RESPONSIVE CONTENT GRID ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0 flex-1">
        
        {/* ================= LEFT / CENTER: GRAPH & CORE INTERACTION ================= */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          
          {/* DAILY STATS SUMMARY DASHBOARD BADGES */}
          <div id="stats_summary_row" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            
            {/* Calories Card */}
            <div className="bg-[#FFE8E0] p-5 rounded-[28px] border border-[#ffcfbf]/40 flex flex-col gap-1 shadow-sm hover:scale-[1.01] transition-transform duration-200 relative overflow-hidden group">
              <div className="absolute top-3 right-3 text-[#FF8E72] opacity-80 group-hover:scale-110 transition-transform">
                <Flame className="w-5 h-5 fill-[#FF8E72]" />
              </div>
              <span className="text-[#FF8E72] font-bold text-xs uppercase tracking-wider">Baby Calories</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-3xl font-black text-[#3D3D3D]">{todayCalories}</span>
                <span className="text-xs font-bold text-[#7C7C7C]">/ {goal.calories} kcal</span>
              </div>
              
              {/* Progress bar */}
              <div className="w-full h-2.5 bg-white/60 rounded-full mt-3 overflow-hidden">
                <div 
                  className="h-full bg-[#FF8E72] rounded-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, (todayCalories / (goal.calories || 1)) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center mt-1.5 text-[10px] text-slate-500 font-bold">
                <span>{Math.round((todayCalories / (goal.calories || 1)) * 100)}% Logged</span>
                <span>{Math.max(0, goal.calories - todayCalories)} kcal left</span>
              </div>
            </div>

            {/* Water Card */}
            <div className="bg-[#D0F0FD] p-5 rounded-[28px] border border-[#a1e2fc]/40 flex flex-col gap-1 shadow-sm hover:scale-[1.01] transition-transform duration-200 relative overflow-hidden group">
              <div className="absolute top-3 right-3 text-[#039BE5] opacity-80 group-hover:scale-110 transition-transform">
                <Droplet className="w-5 h-5 fill-[#039BE5]" />
              </div>
              <span className="text-[#039BE5] font-bold text-xs uppercase tracking-wider">Fluid Intake</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-3xl font-black text-[#3D3D3D]">{todayWater}</span>
                <span className="text-xs font-bold text-[#7C7C7C]">/ {goal.waterMl} ml</span>
              </div>
              
              {/* Progress bar */}
              <div className="w-full h-2.5 bg-white/60 rounded-full mt-3 overflow-hidden">
                <div 
                  className="h-full bg-[#039BE5] rounded-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, (todayWater / (goal.waterMl || 1)) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center mt-1.5 text-[10px] text-slate-500 font-bold">
                <span>{Math.round((todayWater / (goal.waterMl || 1)) * 100)}% Drunk</span>
                <span>{Math.max(0, goal.waterMl - todayWater)} ml left</span>
              </div>
            </div>

            {/* Performance Macro Complete Score */}
            <div className="bg-[#F3E5F5] p-5 rounded-[28px] border border-[#e3caeb]/40 flex flex-col gap-1 shadow-sm hover:scale-[1.01] transition-transform duration-200 relative overflow-hidden group">
              <div className="absolute top-3 right-3 text-[#9C27B0] opacity-80">
                <Trophy className="w-5 h-5 fill-[#9C27B0]/20" />
              </div>
              <span className="text-[#9C27B0] font-bold text-xs uppercase tracking-wider">Diet Balance Score</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-3xl font-black text-[#3D3D3D]">{nutritionScore}</span>
                <span className="text-xs font-bold text-[#7C7C7C]">% Optimal</span>
              </div>
              
              {/* Progress bar */}
              <div className="w-full h-2.5 bg-white/60 rounded-full mt-3 overflow-hidden">
                <div 
                  className="h-full bg-[#9C27B0] rounded-full transition-all duration-500" 
                  style={{ width: `${nutritionScore}%` }}
                />
              </div>
              <div className="flex justify-between items-center mt-1.5 text-[10px] text-slate-500 font-bold">
                <span>Target variety score</span>
                <span>Active checks active</span>
              </div>
            </div>

          </div>

          {/* DYNAMIC TIMELINE TREND CURVE */}
          <div className="flex-1 min-h-[290px]">
            <TrendChart entries={entries} goal={goal} />
          </div>

        </section>

        {/* ================= RIGHT SIDEBAR: FEED & QUICK LOGGERS ================= */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          
          {/* ADVANCED SHORTCUT QUICK LOGS BLOCK */}
          <div id="quick_log_shorcuts_card" className="bg-[#FFFBF2] p-5 rounded-[32px] border border-[#FCE6BD] shadow-xs">
            <h3 className="font-black text-slate-800 tracking-tight text-sm flex items-center justify-between">
              <span>Quick Logger Tap</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsCustomizingShortcuts(!isCustomizingShortcuts)}
                  className="cursor-pointer text-slate-600 hover:text-amber-800 bg-amber-100 hover:bg-amber-200/60 font-black px-2 py-1 rounded-lg transition-all text-[10px] uppercase flex items-center gap-1"
                  title="Customize Speed Logs"
                >
                  <Settings2 className="w-3 h-3" />
                  <span>{isCustomizingShortcuts ? "Done" : "Customize"}</span>
                </button>
                <span className="text-[10px] bg-amber-200/50 text-amber-800 font-bold px-2 py-0.5 rounded focus:outline-hidden uppercase">Speed log</span>
              </div>
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 mb-3">
              {isCustomizingShortcuts 
                ? "Edit the speed button parameters below. Tap Done when you're finished."
                : "Instantly save regular liquid intakes with single-tap shortcuts."}
            </p>
            
            {isCustomizingShortcuts ? (
              <div className="space-y-4">
                {speedLogItems.length === 0 ? (
                  <div className="bg-white p-6 rounded-2xl border-2 border-dashed border-[#FCE6BD] text-center space-y-2">
                    <span className="text-2xl block">🥤</span>
                    <p className="text-xs text-slate-500 font-bold">No speed shortcuts left</p>
                    <p className="text-[10px] text-slate-400">Click the button below to start creating custom sips or formula logs.</p>
                  </div>
                ) : (
                  speedLogItems.map((item, index) => {
                    return (
                      <div key={item.id} className="bg-white p-3.5 rounded-2xl border border-amber-200/50 space-y-2.5 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 text-xs">Button #{index + 1} Shortcut</span>
                          
                          <div className="flex items-center gap-2">
                            {/* Icon Selection Option */}
                            <div className="flex gap-0.5 bg-slate-100 p-0.5 rounded-md shrink-0">
                              {(["droplet", "plus", "bottle", "sparkles"] as const).map((ico) => (
                                <button
                                  key={ico}
                                  type="button"
                                  onClick={() => {
                                    const updated = [...speedLogItems];
                                    updated[index] = { ...updated[index], icon: ico };
                                    setSpeedLogItems(updated);
                                  }}
                                  className={`w-5 h-5 rounded flex items-center justify-center text-xs transition-colors duration-100 ${
                                    item.icon === ico 
                                      ? "bg-amber-200 text-amber-900 font-bold border border-amber-300" 
                                      : "opacity-40 hover:opacity-100 hover:bg-slate-200"
                                  }`}
                                >
                                  {ico === "droplet" ? "💧" : ico === "plus" ? "➕" : ico === "bottle" ? "🍼" : "✨"}
                                </button>
                              ))}
                            </div>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => handleRemoveShortcutItem(item.id)}
                              className="cursor-pointer text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-lg p-1.5 transition-all"
                              title="Delete Shortcut"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className="space-y-0.5">
                            <label className="text-[9px] uppercase font-bold text-slate-400 block">Button Label</label>
                            <input
                              type="text"
                              required
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:border-orange-400 focus:bg-white"
                              value={item.name}
                              onChange={(e) => {
                                const updated = [...speedLogItems];
                                updated[index] = { ...updated[index], name: e.target.value };
                                setSpeedLogItems(updated);
                              }}
                            />
                          </div>
                          <div className="space-y-0.5">
                            <label className="text-[9px] uppercase font-bold text-slate-400 block">Water/Fluid (ml)</label>
                            <input
                              type="number"
                              min="0"
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:border-orange-400 focus:bg-white"
                              value={item.waterMl}
                              onChange={(e) => {
                                const updated = [...speedLogItems];
                                updated[index] = { ...updated[index], waterMl: Math.max(0, parseInt(e.target.value) || 0) };
                                setSpeedLogItems(updated);
                              }}
                            />
                          </div>
                          <div className="space-y-0.5">
                            <label className="text-[9px] uppercase font-bold text-slate-400 block">Calories (kcal)</label>
                            <input
                              type="number"
                              min="0"
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:border-orange-400 focus:bg-white"
                              value={item.calories}
                              onChange={(e) => {
                                const updated = [...speedLogItems];
                                updated[index] = { ...updated[index], calories: Math.max(0, parseInt(e.target.value) || 0) };
                                setSpeedLogItems(updated);
                              }}
                            />
                          </div>
                          <div className="space-y-0.5">
                            <label className="text-[9px] uppercase font-bold text-slate-400 block">Notes</label>
                            <input
                              type="text"
                              placeholder="Helpful details..."
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:border-orange-400 focus:bg-white animate-transition"
                              value={item.notes || ""}
                              onChange={(e) => {
                                const updated = [...speedLogItems];
                                updated[index] = { ...updated[index], notes: e.target.value };
                                setSpeedLogItems(updated);
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Add new shortcut option */}
                <button
                  type="button"
                  onClick={handleAddShortcutItem}
                  className="cursor-pointer w-full py-2.5 px-4 bg-white hover:bg-orange-50/50 border-2 border-dashed border-[#FCE6BD] hover:border-orange-400 text-[#FF8E72] font-black rounded-2xl text-xs tracking-wide transition-all flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Custom Shortcut Button</span>
                </button>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("Reset speed log shortcuts to system defaults? Any custom modifications will be lost.")) {
                        setSpeedLogItems(DEFAULT_SPEED_LOG_ITEMS);
                      }
                    }}
                    className="text-[10px] font-black uppercase tracking-wider text-rose-500 hover:text-rose-700 underline transition-colors cursor-pointer"
                  >
                    Reset defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCustomizingShortcuts(false)}
                    className="cursor-pointer py-1.5 px-3.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-[10px] uppercase shadow-xs transition-all"
                  >
                    Save & Close
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {speedLogItems.length === 0 ? (
                  <div className="bg-white p-5 rounded-2xl border-2 border-[#FCE6BD] text-center space-y-1.5 shadow-2xs">
                    <p className="text-xs text-slate-500 font-bold">No quick log shortcuts active.</p>
                    <p className="text-[10px] text-slate-400">Click Customise in the header to create your own buttons!</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {speedLogItems.map((item, index) => {
                      const isLastAndOdd = index === speedLogItems.length - 1 && speedLogItems.length % 2 !== 0;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleQuickAddShortcut(item)}
                          className={`cursor-pointer flex items-center gap-2.5 bg-white p-3 rounded-2xl border-2 border-[#FCE6BD] shadow-2xs hover:border-orange-400 transition-colors duration-150 text-left ${
                            isLastAndOdd ? "col-span-2" : ""
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-sm ${
                            item.icon === "bottle" ? "bg-orange-100 text-orange-600 font-bold" : "bg-sky-100 text-sky-600"
                          }`}>
                            {item.icon === "droplet" && <Droplet className="w-4 h-4 fill-sky-500 text-sky-600" />}
                            {item.icon === "plus" && <Plus className="w-4 h-4 text-sky-600" />}
                            {item.icon === "bottle" && "🍼"}
                            {item.icon === "sparkles" && <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500/20" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="block text-xs font-black text-[#3D3D3D] truncate">{item.name}</span>
                              {(item.calories > 0 || item.waterMl > 0) && (
                                <span className="text-[9px] bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
                                  {item.calories > 0 ? `${item.calories} kcal` : ""}{item.calories > 0 && item.waterMl > 0 ? " • " : ""}{item.waterMl > 0 ? `${item.waterMl}ml` : ""}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5 truncate">{item.notes || "Instantly save regular liquid intakes."}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* AI OR MANUAL ENTRY UPLOADER FORM */}
          <div className="shrink-0">
            <LogEntryForm 
              onAddEntry={handleAddEntry} 
              templateEntry={templateEntry}
              onClearTemplate={() => setTemplateEntry(null)}
            />
          </div>

          {/* INTUATIVE RECENT FEEDS LIST */}
          <div id="recent_logs_card" className="bg-white rounded-[32px] p-6 shadow-sm border border-[#F2EDE9]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-[#F2EDE9]/60">
              <div>
                <h3 className="font-black text-slate-800 tracking-tight text-base">Intake Feed Log</h3>
                <p className="text-[11px] text-slate-400 font-semibold">{filteredHistoryLogs.length} {filteredHistoryLogs.length === 1 ? "item" : "items"} recorded</p>
              </div>

              {/* Interactive Quick Date Navigator */}
              <div id="intake_log_date_navigator" className="flex items-center gap-1.5 bg-[#FFF9F5] border border-[#FFE8E0] rounded-2xl p-1 shadow-3xs self-start sm:self-auto select-none">
                <button
                  id="intake_log_date_prev_btn"
                  onClick={() => handleShiftDate(-1)}
                  className="cursor-pointer p-1.5 hover:bg-white text-[#FF8E72] hover:text-[#FF7654] rounded-xl transition-all duration-150 active:scale-95 hover:shadow-3xs"
                  title="Previous Day"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="px-3 text-center min-w-[95px]">
                  <span className="block text-[11px] font-black text-[#FF8E72] tracking-tight">
                    {formatDateFull(selectedDate)}
                  </span>
                  {selectedDate === todayDateStr && (
                    <span className="block text-[8px] text-[#FF8E72]/85 font-extrabold uppercase tracking-widest -mt-0.5">Today</span>
                  )}
                </div>
                <button
                  id="intake_log_date_next_btn"
                  onClick={() => handleShiftDate(1)}
                  className="cursor-pointer p-1.5 hover:bg-white text-[#FF8E72] hover:text-[#FF7654] rounded-xl transition-all duration-150 active:scale-95 hover:shadow-3xs"
                  title="Next Day"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* List entries */}
            <div className="space-y-3.5">
              {filteredHistoryLogs.length === 0 ? (
                <div className="py-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                  <div className="text-3xl">🥣</div>
                  <p className="text-xs font-bold">No baby food logs yet today</p>
                  <p className="text-[10px] text-slate-400 max-w-xs leading-relaxed px-4">
                    Upload a puree photo, write a meal description, or use a quick log button above to get started.
                  </p>
                </div>
              ) : (
                filteredHistoryLogs.map((item) => {
                  // Figure out beautiful representation emoji based on keywords
                  let emoji = "🥗";
                  const nameLower = item.foodName.toLowerCase();
                  if (nameLower.includes("water") || nameLower.includes("fluid") || nameLower.includes("sip")) {
                    emoji = "🍼";
                  } else if (nameLower.includes("milk") || nameLower.includes("formula")) {
                    emoji = "🍼";
                  } else if (nameLower.includes("apple") || nameLower.includes("fruit") || nameLower.includes("berry") || nameLower.includes("berries") || nameLower.includes("banana")) {
                    emoji = "🍓";
                  } else if (nameLower.includes("oat") || nameLower.includes("cereal") || nameLower.includes("rice") || nameLower.includes("porridge")) {
                    emoji = "🥣";
                  } else if (nameLower.includes("broccoli") || nameLower.includes("squash") || nameLower.includes("potato") || nameLower.includes("carrot") || nameLower.includes("pea") || nameLower.includes("vegetable")) {
                    emoji = "🥑";
                  }

                  let itemDayStr = "";
                  try {
                    itemDayStr = getLocalDateString(item.timestamp);
                  } catch (_) {}
                  const isSelectedItemDay = itemDayStr === selectedDate;
                  const isToday = itemDayStr === todayDateStr;
                  const isExpanded = expandedId === item.id;
                  const isEditing = editingId === item.id;

                  // 1. EDIT MODE INTERFACE
                  if (isEditing && editForm) {
                    return (
                      <div 
                        key={item.id} 
                        className="flex flex-col gap-3 p-4 rounded-2xl bg-[#FFFBF9] border border-orange-200/60 shadow-xs"
                      >
                        <div className="flex items-center justify-between border-b border-[#FFEFEA] pb-2">
                          <span className="text-xs font-black text-slate-700 flex items-center gap-1">
                            <Edit2 className="w-3.5 h-3.5 text-[#FF8E72]" />
                            Edit logged baby intake
                          </span>
                          <button 
                            type="button" 
                            onClick={() => { setEditingId(null); setEditForm(null); }}
                            className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5 rounded-full hover:bg-slate-100"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-3">
                          {/* Name input */}
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Food Name or Drink type</label>
                            <input 
                              type="text" 
                              value={editForm.foodName}
                              onChange={(e) => setEditForm({ ...editForm, foodName: e.target.value })}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-700"
                            />
                          </div>

                          {/* Nutrition counters */}
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Calories (kcal)</label>
                              <input 
                                type="number" 
                                value={editForm.calories}
                                onChange={(e) => setEditForm({ ...editForm, calories: parseInt(e.target.value) || 0 })}
                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-700"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Fluids / Water (ml)</label>
                              <input 
                                type="number" 
                                value={editForm.waterMl}
                                onChange={(e) => setEditForm({ ...editForm, waterMl: parseInt(e.target.value) || 0 })}
                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-700"
                              />
                            </div>
                          </div>

                          {/* Time details */}
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Time & Date of Feeding</label>
                            <input 
                              type="datetime-local" 
                              value={editForm.timestamp}
                              onChange={(e) => setEditForm({ ...editForm, timestamp: e.target.value })}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-755 cursor-pointer"
                            />
                          </div>

                          {/* Feeding notes */}
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Nutritional Notes & Safety advice</label>
                            <textarea 
                              rows={3}
                              value={editForm.notes}
                              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-700 leading-relaxed"
                              placeholder="Describe texture accepts, allergic markers, reactions..."
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-[#FFEFEA] mt-1">
                          <button
                            type="button"
                            onClick={() => { setEditingId(null); setEditForm(null); }}
                            className="cursor-pointer text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-650 font-bold px-3 py-1.5 rounded-lg transition-colors border border-slate-200/20"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.id)}
                            className="cursor-pointer text-[10px] bg-[#FF8E72] hover:bg-[#ff7554] text-white font-black px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-orange-500/10"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save Log
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // 2. VIEW AND CONVERSATIONAL MODE LIST CELL
                  return (
                    <div 
                      key={item.id} 
                      className={`flex flex-col rounded-2xl transition-all duration-200 border ${
                        isExpanded 
                          ? "bg-white border-orange-100 shadow-md ring-1 ring-orange-100/20" 
                          : "hover:shadow-xs group border-[#F0ECE7]/60 " + (
                              isSelectedItemDay 
                                ? "bg-[#FFFDFB] border-orange-100/30" 
                                : "bg-slate-50/70 border-slate-100/50"
                            )
                      }`}
                    >
                      {/* Main Clickable Header Row: click anywhere to toggle expand/collapse details */}
                      <div 
                        onClick={() => {
                          setExpandedId(isExpanded ? null : item.id);
                        }}
                        className="flex items-start gap-3.5 p-3.5 cursor-pointer select-none"
                      >
                        {/* Image Preview or Emoji */}
                        {item.imageUrl ? (
                          <img 
                            src={item.imageUrl} 
                            alt={item.foodName} 
                            className="w-11 h-11 rounded-xl object-cover border border-[#FCE6BD] shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-11 h-11 bg-[#FFDCA2]/40 rounded-xl flex items-center justify-center text-xl shrink-0">
                            {emoji}
                          </div>
                        )}

                        {/* Content text summarizer */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1.5">
                            <h4 className="font-extrabold text-[#3D3D3D] text-xs truncate pr-2" title={item.foodName}>
                              {item.foodName}
                            </h4>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[9px] text-[#A0A0A0] font-bold font-mono flex items-center gap-0.5 bg-white/85 border border-slate-100/80 px-1 rounded">
                                <Calendar className="w-2.5 h-2.5 text-slate-400" />
                                {isToday ? "Today" : formatDateShort(item.timestamp)} • {formatTime(item.timestamp)}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-350 shrink-0 group-hover:text-orange-400 transition-colors" />
                              )}
                            </div>
                          </div>

                          {/* Mini Nutrition tags row */}
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[10px] text-slate-500 font-bold">
                            {item.calories > 0 && (
                              <span className="flex items-center gap-0.5 text-orange-600 bg-orange-50/40 px-1.5 py-0.5 rounded-md">
                                <span className="inline-block w-1 h-1 rounded-full bg-orange-400"></span>
                                {item.calories} kcal
                              </span>
                            )}
                            {item.waterMl > 0 && (
                              <span className="flex items-center gap-0.5 text-sky-600 bg-sky-50/40 px-1.5 py-0.5 rounded-md">
                                <span className="inline-block w-1 h-1 rounded-full bg-sky-400"></span>
                                {item.waterMl} ml fluids
                              </span>
                            )}
                          </div>

                          {/* Compact ingredients list */}
                          {item.ingredients && item.ingredients.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {item.ingredients.map((ing, i) => (
                                <span key={i} className="text-[9.5px] bg-emerald-50 text-emerald-750 border border-emerald-100/50 font-bold px-1.5 py-0.5 rounded-md shadow-3xs flex items-center gap-0.5">
                                  {ing.name} <span className="text-[8.5px] opacity-80 font-mono">({ing.amount})</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Clamped mini preview representation */}
                          {!isExpanded && item.notes && (
                            <p className="mt-1.5 text-[10px] text-slate-400 line-clamp-1 bg-white/40 rounded px-1.5 py-0.5 border border-slate-100/20 font-sans italic">
                              {item.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 3. EXPANDED VIEW WITH ADVICE AND INTERACTIVE CHAT SCREEN */}
                      {isExpanded && (
                        <div className="px-3.5 pb-4 border-t border-slate-100/80 space-y-3 pt-3">
                          
                          {/* Rich metadata / notes rendering */}
                          <div className="space-y-3">
                            {/* Original Supplemental description if it exists */}
                            {item.supplementalDescription && (
                              <div className="border-b border-dashed border-slate-100 pb-3">
                                <div className="flex items-center justify-between mb-1.5">
                                  <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1 select-none">
                                    <FileText className="w-3 h-3 text-slate-450" />
                                    Original portions description provided
                                  </h5>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyToClipboard(item.supplementalDescription, 'desc-' + item.id)}
                                    className="cursor-pointer text-[9px] font-extrabold text-[#FF8E72] hover:text-[#ff7554] flex items-center gap-1 bg-[#FFF9F5] hover:bg-[#FFE8E0]/40 px-2 py-0.5 rounded-lg border border-[#FFE8E0]/30 transition-all active:scale-95"
                                    title="Copy original description"
                                  >
                                    {copiedId === 'desc-' + item.id ? (
                                      <>
                                        <Check className="w-3 h-3 text-green-500" />
                                        <span>Copied!</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3 text-[#FF8E72]" />
                                        <span>Copy Info</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <div className="text-[11px] text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100/60 leading-normal font-sans italic text-left">
                                  "{item.supplementalDescription}"
                                </div>
                              </div>
                            )}

                            {/* Structured Ingredients list if it exists */}
                            {item.ingredients && item.ingredients.length > 0 && (
                              <div className="border-b border-dashed border-slate-100 pb-3">
                                <h5 className="text-[11px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1 mb-2 select-none">
                                  <FileText className="w-3 h-3 text-emerald-500" />
                                  Structured Food Ingredients
                                </h5>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-left">
                                  {item.ingredients.map((ing, i) => (
                                    <div key={i} className="flex items-center justify-between text-[11px] bg-slate-50/50 hover:bg-slate-50/80 border border-slate-150/40 p-2 rounded-xl transition-all shadow-3xs">
                                      <span className="font-semibold text-slate-700 truncate pr-1" title={ing.name}>{ing.name}</span>
                                      <span className="text-[9.5px] font-mono font-bold bg-[#FFF9F5] text-[#FF8E72] px-1.5 py-0.5 rounded border border-[#FFE8E0]/40 shrink-0">{ing.amount}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1 select-none">
                                  <Sparkles className="w-3 h-3 text-orange-500 fill-orange-400/30" />
                                  Nutritional Intake & safety summary
                                </h5>
                                <div className="flex items-center gap-2">
                                  {item.notes && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyToClipboard(item.notes, 'notes-' + item.id)}
                                      className="cursor-pointer text-[9px] font-extrabold text-[#FF8E72] hover:text-[#ff7554] flex items-center gap-1 bg-[#FFF9F5] hover:bg-[#FFE8E0]/40 px-2 py-0.5 rounded-lg border border-[#FFE8E0]/30 transition-all active:scale-95"
                                      title="Copy custom summary analysis"
                                    >
                                      {copiedId === 'notes-' + item.id ? (
                                        <>
                                          <Check className="w-3 h-3 text-green-500" />
                                          <span>Copied!</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3 text-[#FF8E72]" />
                                          <span>Copy Analysis</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                  {item.confidence !== undefined && (
                                    <span className="text-[9px] text-[#A27351] font-bold font-mono bg-[#FFF9F5] border border-orange-100/50 px-1.5 py-0.5 rounded-md">
                                      AI Conf. {Math.round(item.confidence * 100)}%
                                    </span>
                                  )}
                                </div>
                              </div>
                              
                              <div className="text-[11px] text-slate-600 bg-[#FFFDFB] p-3 rounded-xl border border-orange-100/20 shadow-3xs leading-relaxed font-sans">
                                {item.notes ? (
                                  <div className="space-y-1 text-left">
                                    {renderMarkdownSimple(item.notes)}
                                  </div>
                                ) : (
                                  <span className="text-slate-400 italic">No preparation guidelines available. Click Edit to enter custom guidelines!</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* INTERACTIVE PEDIATRIC CHAT MODULE */}
                          <div className="bg-[#FFFBF9]/70 rounded-2xl p-3 border border-orange-100/40 flex flex-col gap-2.5">
                            <div className="flex items-center gap-1.5 select-none">
                              <MessageSquare className="w-3.5 h-3.5 text-[#FF8E72]" />
                              <h6 className="text-[10px] font-black tracking-wider text-slate-500 uppercase">Ask AI Pediatrician about this meal</h6>
                            </div>

                            {/* Thread area */}
                            <div className="space-y-2 max-h-[190px] overflow-y-auto pr-1">
                              {/* Assistive starter guidelines */}
                              <div className="bg-white p-2.5 rounded-xl border border-slate-100 text-[10.5px] text-slate-500 leading-normal flex flex-col gap-1.5 shadow-2xs">
                                <div>
                                  💡 Want guidance for <strong>{item.foodName}</strong>? Ask about suitable age targets, choke controls, substitute lists, or allergic tests. Select a question helper below:
                                </div>
                                <div className="flex flex-wrap gap-1.5 mt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleAskAiAboutFood(item, `Is this version safe for my baby's developmental stage?`)}
                                    disabled={!!aiAsking}
                                    className="cursor-pointer text-[9.5px] font-extrabold bg-[#FFF1EE] hover:bg-[#FF8E72] hover:text-white text-[#FF8E72] px-2 py-1 rounded-lg transition-colors border border-orange-100/60"
                                  >
                                    "Is stage appropriate?"
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAskAiAboutFood(item, `What allergen symptoms should I monitor when introducing this?`)}
                                    disabled={!!aiAsking}
                                    className="cursor-pointer text-[9.5px] font-extrabold bg-[#FFF1EE] hover:bg-[#FF8E72] hover:text-white text-[#FF8E72] px-2 py-1 rounded-lg transition-colors border border-orange-100/60"
                                  >
                                    "Monitor which allergens?"
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAskAiAboutFood(item, `How can I customize this prep to make it safer?`)}
                                    disabled={!!aiAsking}
                                    className="cursor-pointer text-[9.5px] font-extrabold bg-[#FFF1EE] hover:bg-[#FF8E72] hover:text-white text-[#FF8E72] px-2 py-1 rounded-lg transition-colors border border-orange-100/60"
                                  >
                                    "Make prep safer?"
                                  </button>
                                </div>
                              </div>

                              {/* Message bubble map */}
                              {(chatMessages[item.id] || []).map((msg, mIdx) => (
                                <div 
                                  key={mIdx} 
                                  className={`p-2.5 rounded-xl text-[11px] leading-relaxed border flex flex-col ${
                                    msg.role === "user" 
                                      ? "bg-slate-100/60 border-slate-200/50 ml-6 rounded-tr-none text-slate-700" 
                                      : "bg-orange-50/25 border-orange-100/30 mr-6 rounded-tl-none font-medium text-slate-800"
                                  }`}
                                >
                                  <span className="text-[8px] font-black tracking-wider text-slate-400 capitalize mb-0.5">
                                    {msg.role === "user" ? "You" : "Pediatric Spec AI"}
                                  </span>
                                  <div className="space-y-1">
                                    {msg.role === "user" ? msg.content : renderMarkdownSimple(msg.content)}
                                  </div>
                                </div>
                              ))}

                              {/* Spinner state */}
                              {aiAsking === item.id && (
                                <div className="p-2.5 rounded-xl text-[11px] leading-relaxed bg-slate-50 border border-slate-100 mr-6 rounded-tl-none text-slate-500 animate-pulse flex items-center gap-1.5 font-medium select-none">
                                  <span className="flex gap-1 bg-transparent">
                                    <span className="w-1.5 h-1.5 bg-[#FF8E72] rounded-full animate-bounce"></span>
                                    <span className="w-1.5 h-1.5 bg-[#FF8E72] rounded-full animate-bounce delay-100"></span>
                                    <span className="w-1.5 h-1.5 bg-[#FF8E72] rounded-full animate-bounce delay-200"></span>
                                  </span>
                                  <span>Nutrition Specialist AI is typing...</span>
                                </div>
                              )}
                            </div>

                            {/* Question typed input bar */}
                            <div className="flex gap-1.5 items-center bg-white border border-slate-200 rounded-xl px-2.5 py-1 focus-within:border-[#FF8E72] transition-colors shadow-2xs">
                              <input 
                                type="text"
                                value={customQuestionInput[item.id] || ""}
                                onChange={(e) => setCustomQuestionInput({ ...customQuestionInput, [item.id]: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !aiAsking && (customQuestionInput[item.id] || "").trim()) {
                                    handleAskAiAboutFood(item);
                                  }
                                }}
                                placeholder="Do I offer this warm? Any gluten concerns?"
                                className="flex-1 bg-transparent px-1 py-1 text-xs focus:outline-none font-semibold text-slate-700 placeholder-slate-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleAskAiAboutFood(item)}
                                disabled={!!aiAsking || !(customQuestionInput[item.id] || "").trim()}
                                className="cursor-pointer bg-[#FF8E72] hover:bg-[#ff7554] disabled:opacity-45 disabled:cursor-not-allowed text-white p-1.5 rounded-lg transition-all"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* ACTION BUTTON FOOTER BAR */}
                          <div className="flex items-center justify-between border-t border-slate-100 pt-3 mt-1 text-[10px]">
                            {/* Source and AI badge */}
                            <span className="text-[8px] tracking-wider uppercase font-extrabold text-[#7C7C7C] flex items-center gap-1 select-none">
                              {item.source === "capture" ? (
                                <>
                                  <Sparkles className="w-2.5 h-2.5 text-orange-500" />
                                  AI Analyzed Portion
                                </>
                              ) : (
                                "Manual Form Logged"
                              )}
                            </span>

                            {/* Secondary trigger tools */}
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Duplicate to Today Action */}
                              <button
                                type="button"
                                onClick={() => handleDuplicateToToday(item)}
                                className="cursor-pointer text-[10px] text-slate-500 hover:text-orange-700 font-bold transition-all flex items-center gap-1 bg-slate-50 hover:bg-orange-50/60 px-2 py-1 rounded-lg border border-slate-100 hover:border-orange-100 shadow-3xs"
                                title="Duplicate this exact meal to today"
                              >
                                <Copy className="w-3 h-3 text-[#FF8E72]" />
                                Duplicate to Today
                              </button>

                              {/* Use as Template Action */}
                              <button
                                type="button"
                                onClick={() => setTemplateEntry(item)}
                                className="cursor-pointer text-[10px] text-slate-500 hover:text-orange-750 font-bold transition-all flex items-center gap-1 bg-slate-50 hover:bg-orange-50/50 px-2 py-1 rounded-lg border border-slate-100 hover:border-orange-100 shadow-3xs"
                                title="Use this meal as a baseline template to make adjustments"
                              >
                                <Sparkles className="w-3 h-3 text-amber-500 fill-amber-400/10" />
                                Use as Template
                              </button>

                              {/* Edit Action */}
                              <button
                                type="button"
                                onClick={() => startEditing(item)}
                                className="cursor-pointer text-[10px] text-slate-500 hover:text-orange-700 font-bold transition-all flex items-center gap-1 bg-slate-50 hover:bg-[#FFF1EE] px-2 py-1 rounded-lg border border-slate-100 hover:border-orange-100 shadow-3xs"
                              >
                                <Edit2 className="w-3 h-3 text-[#FF8E72]" />
                                Edit Entry
                              </button>

                              {/* Deletion confirmations */}
                              <div className="flex items-center">
                                {deletingId === item.id ? (
                                  <div className="flex items-center gap-1.5 bg-red-50 px-2 py-1 rounded-xl border border-red-150 shadow-2xs">
                                    <span className="text-[8px] text-red-700 font-black uppercase tracking-wider">Are you sure?</span>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteEntry(item.id)}
                                      className="cursor-pointer text-[9px] bg-red-650 hover:bg-red-700 text-white font-black px-2 py-0.5 rounded transition-colors"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingId(null)}
                                      className="cursor-pointer text-[9px] text-slate-500 hover:text-slate-700 font-bold px-1"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setDeletingId(item.id)}
                                    className="cursor-pointer text-[#A0A0A0] hover:text-red-700 transition-colors p-1.5 rounded-lg hover:bg-slate-100/60 flex items-center gap-1"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span className="font-bold">Delete</span>
                                  </button>
                                )}
                              </div>
                            </div>

                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>


          </div>

        </section>
      </div>

      {/* ================= PROFILE SETUP ONBOARDING MODAL ================= */}
      {isVerified && (!babyName.trim() || !babyBirthday.trim() || !babySex.trim()) && (
        <div id="profile_setup_modal" className="fixed inset-0 bg-[#3D3D3D]/50 backdrop-blur-md flex items-center justify-center p-4 z-[9999]">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="bg-white rounded-[32px] max-w-md w-full shadow-2xl border border-[#FFE8E0] overflow-hidden p-6 sm:p-8 flex flex-col gap-6"
          >
            {/* Header Graphic / Title */}
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-2xl overflow-hidden shadow-lg shadow-orange-500/5 shrink-0 transform hover:rotate-3 transition-transform border border-orange-100/40">
                <img src={babyIcon} alt="TinyTummy Custom Icon" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-black text-[#3D3D3D] tracking-tight">
                  Welcome to TinyTummy!
                </h2>
                <p className="text-xs text-[#8C8C8C] font-semibold px-2">
                  Please configure your baby's profile to deliver precise nutritional tracking and custom AI advice.
                </p>
              </div>
            </div>

            <form 
              onSubmit={(e) => {
                e.preventDefault();
                if (!tempName.trim()) {
                  setSetupError("Please enter your baby's name.");
                  return;
                }
                if (!tempBirthday) {
                  setSetupError("Please select your baby's birthday.");
                  return;
                }
                const birthDate = new Date(tempBirthday);
                if (isNaN(birthDate.getTime()) || birthDate > new Date()) {
                  setSetupError("Please select a valid birth date in the past.");
                  return;
                }
                if (!tempSex) {
                  setSetupError("Please select M (Male) or F (Female) for sex.");
                  return;
                }

                // Apply states and save
                setBabyName(tempName.trim());
                setBabyBirthday(tempBirthday);
                setBabySex(tempSex);
                localStorage.setItem("baby_name", tempName.trim());
                localStorage.setItem("baby_birthday", tempBirthday);
                localStorage.setItem("baby_sex", tempSex);
              }}
              className="space-y-4"
            >
              {/* Baby Name field */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Baby's Name
                </label>
                <input
                  type="text"
                  value={tempName}
                  onChange={(e) => {
                    setTempName(e.target.value);
                    if (setupError) setSetupError(null);
                  }}
                  placeholder="e.g. Leo, Mia"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-800"
                />
              </div>

              {/* Baby Birthday field */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Baby's Birthday
                </label>
                <input
                  type="date"
                  value={tempBirthday}
                  onChange={(e) => {
                    setTempBirthday(e.target.value);
                    if (setupError) setSetupError(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-800"
                />
              </div>

              {/* Baby Sex options */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Baby's Sex Option
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTempSex("M");
                      if (setupError) setSetupError(null);
                    }}
                    className={`cursor-pointer py-3.5 rounded-2xl font-black text-xs tracking-wider transition-all border-2 flex items-center justify-center gap-2 ${
                      tempSex === "M"
                        ? "bg-[#FF8E72] border-[#FF8E72] text-white shadow-md shadow-orange-500/10"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    👦 M (Male)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTempSex("F");
                      if (setupError) setSetupError(null);
                    }}
                    className={`cursor-pointer py-3.5 rounded-2xl font-black text-xs tracking-wider transition-all border-2 flex items-center justify-center gap-2 ${
                      tempSex === "F"
                        ? "bg-[#FF8E72] border-[#FF8E72] text-white shadow-md shadow-orange-500/10"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    👧 F (Female)
                  </button>
                </div>
              </div>

              {setupError && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-2xl text-[11px] text-red-700 leading-relaxed font-semibold flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{setupError}</span>
                </div>
              )}

              {/* Submit button */}
              <button
                type="submit"
                className="cursor-pointer w-full mt-2 py-3 px-4 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white font-extrabold rounded-2xl text-xs sm:text-sm tracking-wide shadow-md shadow-orange-500/15 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4 text-white" />
                <span>Save Profile & Start Tracking</span>
              </button>
            </form>
          </motion.div>
        </div>
      )}

      {/* ================= EDIT PROFILE MODAL ================= */}
      {showEditProfile && (
        <div id="edit_profile_modal" className="fixed inset-0 bg-[#3D3D3D]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white rounded-[32px] max-w-sm w-full shadow-2xl border border-[#FFE8E0] overflow-hidden p-6 flex flex-col gap-5"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg overflow-hidden border border-orange-100/30">
                  <img src={babyIcon} alt="TinyTummy Icon" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </div>
                <h3 className="font-black text-lg text-[#3D3D3D] tracking-tight">Edit Baby Profile</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEditProfile(false)}
                className="cursor-pointer p-1.5 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {/* Form */}
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                if (!tempName.trim()) {
                  setSetupError("Please enter your baby's name.");
                  return;
                }
                if (!tempBirthday) {
                  setSetupError("Please select your baby's birthday.");
                  return;
                }
                const birthDate = new Date(tempBirthday);
                if (isNaN(birthDate.getTime()) || birthDate > new Date()) {
                  setSetupError("Please select a valid birth date.");
                  return;
                }
                if (!tempSex) {
                  setSetupError("Please select M or F for sex.");
                  return;
                }

                // Apply states and save
                setBabyName(tempName.trim());
                setBabyBirthday(tempBirthday);
                setBabySex(tempSex);
                setShowEditProfile(false);
                setSetupError(null);
              }}
              className="space-y-4"
            >
              {/* Baby Name field */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Baby Name
                </label>
                <input
                  type="text"
                  value={tempName}
                  onChange={(e) => {
                    setTempName(e.target.value);
                    if (setupError) setSetupError(null);
                  }}
                  placeholder="e.g. Leo"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-800"
                />
              </div>

              {/* Baby Birthday field */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Birthday
                </label>
                <input
                  type="date"
                  value={tempBirthday}
                  onChange={(e) => {
                    setTempBirthday(e.target.value);
                    if (setupError) setSetupError(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-800"
                />
              </div>

              {/* Baby Sex options */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Sex Option
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTempSex("M");
                      if (setupError) setSetupError(null);
                    }}
                    className={`cursor-pointer py-2 rounded-xl font-black text-xs tracking-wider transition-all border-2 flex items-center justify-center gap-1.5 ${
                      tempSex === "M"
                        ? "bg-[#FF8E72] border-[#FF8E72] text-white shadow-xs"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    👦 M
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTempSex("F");
                      if (setupError) setSetupError(null);
                    }}
                    className={`cursor-pointer py-2 rounded-xl font-black text-xs tracking-wider transition-all border-2 flex items-center justify-center gap-1.5 ${
                      tempSex === "F"
                        ? "bg-[#FF8E72] border-[#FF8E72] text-white shadow-xs"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    👧 F
                  </button>
                </div>
              </div>

              {setupError && (
                <div className="p-2.5 bg-red-50 border border-red-100 rounded-xl text-[10px] text-red-750 leading-relaxed font-semibold flex items-center gap-1.5">
                  <span>⚠️</span>
                  <span>{setupError}</span>
                </div>
              )}

              {/* Submit button */}
              <button
                type="submit"
                className="cursor-pointer w-full mt-2 py-2.5 px-4 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white font-extrabold rounded-xl text-xs tracking-wide shadow-xs active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5 text-white" />
                <span>Save Profile Info</span>
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
