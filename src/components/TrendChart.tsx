import { useState } from "react";
import { LogEntry, NutritionalGoal } from "../types";

interface TrendChartProps {
  entries: LogEntry[];
  goal: NutritionalGoal;
}

const getLocalDateString = (dateInput: string | Date | number): string => {
  const d = new Date(dateInput);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function TrendChart({ entries, goal }: TrendChartProps) {
  const [metric, setMetric] = useState<"calories" | "water">("calories");

  // Get last 7 days including today
  const getLast7Days = () => {
    const list = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      list.push(d);
    }
    return list;
  };

  const days = getLast7Days();

  // Formats date to simple "Mon 5th" format
  const formatDateLabel = (date: Date) => {
    const formatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
    const dayNumeric = date.getDate();
    // Simple suffix
    let suffix = "th";
    if (dayNumeric === 1 || dayNumeric === 21 || dayNumeric === 31) suffix = "st";
    else if (dayNumeric === 2 || dayNumeric === 22) suffix = "nd";
    else if (dayNumeric === 3 || dayNumeric === 23) suffix = "rd";

    return `${formatter.format(date)} ${dayNumeric}`;
  };

  const trendData = days.map((day) => {
    const dateStr = getLocalDateString(day);
    // Filter entries of that specific local day
    const dayEntries = entries.filter((entry) => {
      const entryDateStr = getLocalDateString(entry.timestamp);
      return entryDateStr === dateStr;
    });

    const totalCalories = dayEntries.reduce((sum, e) => sum + e.calories, 0);
    const totalWater = dayEntries.reduce((sum, e) => sum + e.waterMl, 0);

    return {
      date: day,
      label: formatDateLabel(day),
      calories: totalCalories,
      water: totalWater,
    };
  });

  // Calculate the chart scaling
  const maxVal = Math.max(
    ...trendData.map((d) => (metric === "calories" ? d.calories : d.water)),
    metric === "calories" ? goal.calories : goal.waterMl,
    100 // Prevent division by zero / tiny heights
  ) * 1.15; // Give some padding at the top

  const goalValue = metric === "calories" ? goal.calories : goal.waterMl;
  const unit = metric === "calories" ? "kcal" : "ml";
  const accentColor = metric === "calories" ? "#FF8E72" : "#039BE5";
  const gradientId = `trend-gradient-${metric}`;

  // SVG dimensions
  const height = 180;
  const width = 500;
  const paddingLeft = 40;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 25;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  // Convert (index, value) to SVG coordinates
  const getCoordinates = (index: number, val: number) => {
    const x = paddingLeft + (index / 6) * chartWidth;
    const y = paddingTop + chartHeight - (val / maxVal) * chartHeight;
    return { x, y };
  };

  // Generate SVG Path for line
  const points = trendData.map((d, idx) => {
    const val = metric === "calories" ? d.calories : d.water;
    return getCoordinates(idx, val);
  });

  const linePath = points.reduce((path, p, idx) => {
    return path + `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`;
  }, "");

  // Generate Area Path for gradient fill
  const areaPath = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x} ${paddingTop + chartHeight} L ${points[0].x} ${paddingTop + chartHeight} Z`
    : "";

  // Goal y-coordinate
  const goalY = paddingTop + chartHeight - (goalValue / maxVal) * chartHeight;

  return (
    <div id="trend_chart_card" className="bg-white rounded-[32px] p-6 border border-[#F2EDE9] shadow-sm transition-all duration-300 flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="font-bold text-[#3D3D3D] tracking-tight text-base">Weekly Nutritional Trend</h3>
          <p className="text-xs text-[#8C8C8C] mt-0.5">Track calorie and water intake progression</p>
        </div>

        {/* Toggle Switch */}
        <div id="trend_toggle_tabs" className="inline-flex bg-[#FFF9F5] p-1 rounded-xl border border-[#FFE8E0] self-start sm:self-auto select-none">
          <button
            onClick={() => setMetric("calories")}
            className={`cursor-pointer px-4.5 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 uppercase tracking-wider ${
              metric === "calories"
                ? "bg-[#FF8E72] text-white shadow-xs"
                : "text-[#7C7C7C] hover:text-[#3D3D3D]"
            }`}
          >
            Calories (kcal)
          </button>
          <button
            onClick={() => setMetric("water")}
            className={`cursor-pointer px-4.5 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 uppercase tracking-wider ${
              metric === "water"
                ? "bg-[#039BE5] text-white shadow-xs"
                : "text-[#7C7C7C] hover:text-[#3D3D3D]"
            }`}
          >
            Water (ml)
          </button>
        </div>
      </div>

      {/* Graphical Panel */}
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible font-sans"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.25" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line
            x1={paddingLeft}
            y1={paddingTop}
            x2={width - paddingRight}
            y2={paddingTop}
            stroke="#f1f5f9"
            strokeDasharray="3"
          />
          <line
            x1={paddingLeft}
            y1={paddingTop + chartHeight / 2}
            x2={width - paddingRight}
            y2={paddingTop + chartHeight / 2}
            stroke="#f1f5f9"
            strokeDasharray="3"
          />
          <line
            x1={paddingLeft}
            y1={paddingTop + chartHeight}
            x2={width - paddingRight}
            y2={paddingTop + chartHeight}
            stroke="#F2EDE9"
            strokeWidth="1.5"
          />

          {/* Vertical Grid Marks */}
          {points.map((p, idx) => (
            <line
              key={idx}
              x1={p.x}
              y1={paddingTop}
              x2={p.x}
              y2={paddingTop + chartHeight}
              stroke="#FFF9F5"
              strokeWidth="2"
            />
          ))}

          {/* Goal line (only draw if visible and reasonable) */}
          {goalY >= paddingTop && goalY <= paddingTop + chartHeight && (
            <g>
              <line
                x1={paddingLeft}
                y1={goalY}
                x2={width - paddingRight}
                y2={goalY}
                stroke={metric === "calories" ? "#FF8E72" : "#039BE5"}
                strokeWidth="1.5"
                strokeDasharray="4 3"
                opacity="0.6"
              />
              <text
                x={width - paddingRight - 4}
                y={goalY - 4}
                textAnchor="end"
                className="fill-slate-400 font-semibold text-[8px] tracking-widest uppercase"
              >
                Goal ({goalValue} {unit})
              </text>
            </g>
          )}

          {/* Shaded Area */}
          {areaPath && (
            <path d={areaPath} fill={`url(#${gradientId})`} />
          )}

          {/* Intake Trend Line */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Interactive Nodes / Highlight Points */}
          {points.map((p, idx) => {
            const dataVal = metric === "calories" ? trendData[idx].calories : trendData[idx].water;
            const isFilledGoal = dataVal >= goalValue;
            return (
              <g key={idx} className="group cursor-pointer">
                {/* Outer halo */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="6"
                  fill={isFilledGoal ? "#22c55e" : accentColor}
                  className="opacity-0 group-hover:opacity-20 transition-opacity duration-150"
                />
                {/* Inner dot */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="3.5"
                  fill="white"
                  stroke={isFilledGoal ? "#22c55e" : accentColor}
                  strokeWidth="2"
                />
                {/* Mini Hover Tooltip (drawn on SVG directly) */}
                <g className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                  <rect
                    x={p.x - 30}
                    y={p.y - 26}
                    width="60"
                    height="18"
                    rx="4"
                    fill="#1e293b"
                  />
                  <text
                    x={p.x}
                    y={p.y - 14}
                    textAnchor="middle"
                    fill="white"
                    className="text-[8px] font-semibold"
                  >
                    {dataVal} {unit}
                  </text>
                </g>
              </g>
            );
          })}

          {/* X Axis Labels */}
          {trendData.map((d, idx) => (
            <text
              key={idx}
              x={getCoordinates(idx, 0).x}
              y={height - 8}
              textAnchor="middle"
              className="fill-slate-500 text-[8px] font-semibold tracking-wider font-mono uppercase"
            >
              {d.label}
            </text>
          ))}

          {/* Y Axis Labels (Left Side) */}
          <text
            x={paddingLeft - 6}
            y={paddingTop + 3}
            textAnchor="end"
            className="fill-slate-400 text-[8px] font-mono"
          >
            {Math.round(maxVal)}
          </text>
          <text
            x={paddingLeft - 6}
            y={paddingTop + chartHeight / 2 + 3}
            textAnchor="end"
            className="fill-slate-400 text-[8px] font-mono"
          >
            {Math.round(maxVal / 2)}
          </text>
          <text
            x={paddingLeft - 6}
            y={paddingTop + chartHeight + 3}
            textAnchor="end"
            className="fill-slate-400 text-[8px] font-mono"
          >
            0
          </text>
        </svg>
      </div>

      {/* Interactive Legend details */}
      <div className="flex items-center justify-between border-t border-slate-50 mt-4 pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accentColor }}></span>
          <span>Actual Intake</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="border-t-2 border-dashed w-5" style={{ borderColor: metric === "calories" ? "#ffd8a8" : "#90e0ef" }}></span>
          <span>Daily Target</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600 font-medium">
          <span>Avg:</span>
          <span className="font-mono text-slate-800">
            {Math.round(
              trendData.reduce((sum, d) => sum + (metric === "calories" ? d.calories : d.water), 0) / 7
            )} {unit}
          </span>
        </div>
      </div>
    </div>
  );
}
