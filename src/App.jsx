// import { useState, useEffect, useRef } from "react";
import React from "react";
import { useState, useEffect, useRef } from "react";


const API_BASE = "https://api.github.com";

// Sleek loading spinner
const Spinner = () => (
  <div className="flex items-center justify-center py-12">
    <div
      style={{
        width: 40,
        height: 40,
        border: "3px solid rgba(255,255,255,0.08)",
        borderTop: "3px solid #22d3ee",
        borderRadius: "50%",
        animation: "spin 0.8s linear infinite",
      }}
    />
  </div>
);

// Score ring component
const ScoreRing = ({ score, size = 140, label }) => {
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 75 ? "#22d3ee" : score >= 50 ? "#facc15" : score >= 30 ? "#fb923c" : "#f87171";

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="8"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)" }}
        />
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill="white"
          fontSize={size * 0.28}
          fontWeight="700"
          style={{ transform: "rotate(90deg)", transformOrigin: "center" }}
          fontFamily="'JetBrains Mono', monospace"
        >
          {score}
        </text>
      </svg>
      {label && (
        <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 12, letterSpacing: 1 }}>
          {label}
        </span>
      )}
    </div>
  );
};

// Mini score bar
const ScoreBar = ({ label, score, icon }) => {
  const color =
    score >= 75 ? "#22d3ee" : score >= 50 ? "#facc15" : score >= 30 ? "#fb923c" : "#f87171";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between items-center">
        <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 13 }}>
          {icon} {label}
        </span>
        <span style={{ color, fontSize: 13, fontFamily: "'JetBrains Mono', monospace" }}>
          {score}
        </span>
      </div>
      <div
        style={{
          height: 4,
          borderRadius: 2,
          background: "rgba(255,255,255,0.06)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${score}%`,
            background: color,
            borderRadius: 2,
            transition: "width 1s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
    </div>
  );
};

// Badge component
const Badge = ({ children, variant = "default" }) => {
  const styles = {
    strength: { background: "rgba(34,211,238,0.1)", color: "#22d3ee", border: "1px solid rgba(34,211,238,0.2)" },
    flag: { background: "rgba(248,113,113,0.1)", color: "#f87171", border: "1px solid rgba(248,113,113,0.2)" },
    default: { background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.08)" },
    lang: { background: "rgba(139,92,246,0.1)", color: "#a78bfa", border: "1px solid rgba(139,92,246,0.2)" },
  };
  return (
    <span
      style={{
        ...styles[variant],
        padding: "4px 10px",
        borderRadius: 6,
        fontSize: 12,
        display: "inline-block",
        fontFamily: "'JetBrains Mono', monospace",
      }}
    >
      {children}
    </span>
  );
};

// Card wrapper
const Card = ({ children, style = {} }) => (
  <div
    style={{
      background: "rgba(255,255,255,0.02)",
      border: "1px solid rgba(255,255,255,0.06)",
      borderRadius: 16,
      padding: 24,
      ...style,
    }}
  >
    {children}
  </div>
);

// ── GitHub data fetching ──

async function fetchGitHubProfile(username) {
  const userRes = await fetch(`${API_BASE}/users/${username}`);
  if (!userRes.ok) throw new Error("User not found");
  const user = await userRes.json();

  const reposRes = await fetch(
    `${API_BASE}/users/${username}/repos?per_page=100&sort=updated&type=owner`
  );
  const repos = await reposRes.json();

  // Fetch README for top repos (by stars then recent)
  const topRepos = [...repos]
    .sort((a, b) => b.stargazers_count - a.stargazers_count)
    .slice(0, 8);

  const repoDetails = await Promise.all(
    topRepos.map(async (repo) => {
      let readmeContent = null;
      let languages = {};
      try {
        const readmeRes = await fetch(`${API_BASE}/repos/${username}/${repo.name}/readme`, {
          headers: { Accept: "application/vnd.github.v3.raw" },
        });
        if (readmeRes.ok) readmeContent = await readmeRes.text();
      } catch {}
      try {
        const langRes = await fetch(`${API_BASE}/repos/${username}/${repo.name}/languages`);
        if (langRes.ok) languages = await langRes.json();
      } catch {}
      return { ...repo, readmeContent, languages };
    })
  );

  // Fetch recent events for activity analysis
  const eventsRes = await fetch(`${API_BASE}/users/${username}/events/public?per_page=100`);
  const events = eventsRes.ok ? await eventsRes.json() : [];

  return { user, repos, repoDetails, events };
}

// ── Scoring Engine ──

function computeScores(data) {
  const { user, repos, repoDetails, events } = data;
  const totalRepos = repos.length;

  // 1. Documentation Score
  const reposWithReadme = repoDetails.filter((r) => r.readmeContent && r.readmeContent.length > 200).length;
  const readmeQuality = repoDetails.reduce((sum, r) => {
    if (!r.readmeContent) return sum;
    let q = 0;
    const c = r.readmeContent.toLowerCase();
    if (r.readmeContent.length > 500) q += 20;
    if (r.readmeContent.length > 1500) q += 10;
    if (c.includes("##") || c.includes("###")) q += 15;
    if (c.includes("install") || c.includes("setup") || c.includes("getting started")) q += 15;
    if (c.includes("```") || c.includes("usage")) q += 10;
    if (c.includes("screenshot") || c.includes(".png") || c.includes(".gif") || c.includes(".jpg")) q += 10;
    if (c.includes("tech") || c.includes("stack") || c.includes("built with")) q += 10;
    if (c.includes("license")) q += 5;
    if (c.includes("contributing") || c.includes("contribution")) q += 5;
    return sum + Math.min(q, 100);
  }, 0);
  const docScore = totalRepos === 0 ? 0 : Math.round(
    (reposWithReadme / Math.min(totalRepos, 8)) * 50 +
    (readmeQuality / (repoDetails.length || 1)) * 0.5
  );

  // 2. Activity & Consistency Score
  const now = new Date();
  const pushEvents = events.filter((e) => e.type === "PushEvent");
  const eventDates = pushEvents.map((e) => new Date(e.created_at).toDateString());
  const uniqueDays = new Set(eventDates).size;
  const recentActivity = pushEvents.filter(
    (e) => now - new Date(e.created_at) < 30 * 24 * 60 * 60 * 1000
  ).length;
  const activityScore = Math.min(
    100,
    Math.round(uniqueDays * 3.5 + recentActivity * 2 + (user.public_repos > 10 ? 10 : 0))
  );

  // 3. Code Quality & Structure Score
  const hasDescription = repos.filter((r) => r.description && r.description.length > 10).length;
  const hasTopics = repos.filter((r) => r.topics && r.topics.length > 0).length;
  const notForked = repos.filter((r) => !r.fork).length;
  const hasLicense = repos.filter((r) => r.license).length;
  const codeScore = totalRepos === 0 ? 0 : Math.min(
    100,
    Math.round(
      (hasDescription / totalRepos) * 30 +
      (hasTopics / totalRepos) * 20 +
      (notForked / totalRepos) * 20 +
      (hasLicense / totalRepos) * 15 +
      (repoDetails.filter((r) => Object.keys(r.languages).length > 1).length / repoDetails.length) * 15
    )
  );

  // 4. Impact Score
  const totalStars = repos.reduce((s, r) => s + r.stargazers_count, 0);
  const totalForks = repos.reduce((s, r) => s + r.forks_count, 0);
  const totalWatchers = repos.reduce((s, r) => s + r.watchers_count, 0);
  const impactScore = Math.min(
    100,
    Math.round(
      Math.min(totalStars * 3, 40) +
      Math.min(totalForks * 5, 25) +
      Math.min(user.followers * 2, 20) +
      Math.min(notForked > 5 ? 15 : notForked * 3, 15)
    )
  );

  // 5. Technical Depth Score
  const allLangs = {};
  repoDetails.forEach((r) => {
    Object.entries(r.languages).forEach(([lang, bytes]) => {
      allLangs[lang] = (allLangs[lang] || 0) + bytes;
    });
  });
  const langCount = Object.keys(allLangs).length;
  const hasVariedSize = repos.some((r) => r.size > 500) && repos.some((r) => r.size > 2000);
  const techScore = Math.min(
    100,
    Math.round(
      Math.min(langCount * 8, 40) +
      (hasVariedSize ? 20 : 0) +
      Math.min(totalRepos * 2, 20) +
      (user.bio ? 10 : 0) +
      (user.blog ? 10 : 0)
    )
  );

  const overall = Math.round(
    docScore * 0.25 + activityScore * 0.2 + codeScore * 0.2 + impactScore * 0.15 + techScore * 0.2
  );

  return {
    overall,
    documentation: Math.min(docScore, 100),
    activity: activityScore,
    codeQuality: codeScore,
    impact: impactScore,
    technicalDepth: techScore,
    languages: allLangs,
    stats: { totalStars, totalForks, totalWatchers, totalRepos, notForked, langCount },
  };
}

// ── AI Analysis ──

async function getAIAnalysis(data, scores) {
  const { user, repoDetails } = data;
  const repoSummaries = repoDetails
    .slice(0, 6)
    .map(
      (r) =>
        `- ${r.name}: ${r.description || "no description"} | Stars: ${r.stargazers_count} | Lang: ${Object.keys(r.languages).join(",")} | README: ${r.readmeContent ? r.readmeContent.length + " chars" : "missing"} | Topics: ${(r.topics || []).join(",") || "none"}`
    )
    .join("\n");

  const prompt = `You are a senior tech recruiter and GitHub profile expert. Analyze this developer's GitHub profile and provide actionable feedback.

PROFILE: ${user.login}
Bio: ${user.bio || "none"}
Public repos: ${user.public_repos} | Followers: ${user.followers} | Following: ${user.following}

SCORES (out of 100):
- Overall: ${scores.overall}
- Documentation: ${scores.documentation}
- Activity: ${scores.activity}  
- Code Quality: ${scores.codeQuality}
- Impact: ${scores.impact}
- Technical Depth: ${scores.technicalDepth}

TOP REPOSITORIES:
${repoSummaries}

Languages: ${Object.keys(scores.languages).join(", ")}

Respond in this EXACT JSON format only, no markdown, no backticks:
{
  "headline": "One-line verdict on this profile (be specific, not generic)",
  "strengths": ["strength1", "strength2", "strength3"],
  "redFlags": ["flag1", "flag2", "flag3"],
  "recommendations": [
    {"title": "Short title", "detail": "Specific actionable step with repo names if possible", "priority": "high|medium|low"},
    {"title": "Short title", "detail": "Specific actionable step", "priority": "high|medium|low"},
    {"title": "Short title", "detail": "Specific actionable step", "priority": "high|medium|low"},
    {"title": "Short title", "detail": "Specific actionable step", "priority": "high|medium|low"},
    {"title": "Short title", "detail": "Specific actionable step", "priority": "high|medium|low"}
  ],
  "recruiterTakeaway": "What a recruiter would think seeing this profile in 30 seconds"
}`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const result = await response.json();
    const text = result.content
      .map((b) => b.text || "")
      .filter(Boolean)
      .join("");
    return JSON.parse(text.replace(/```json|```/g, "").trim());
  } catch (err) {
    console.error("AI analysis failed:", err);
    return null;
  }
}

// ── Main App ──

export default function App() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [aiInsights, setAiInsights] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const resultRef = useRef(null);

  const extractUsername = (input) => {
    const trimmed = input.trim().replace(/\/+$/, "");
    const match = trimmed.match(/github\.com\/([a-zA-Z0-9-]+)/);
    return match ? match[1] : trimmed;
  };

  const analyze = async () => {
    const username = extractUsername(input);
    if (!username) return setError("Please enter a GitHub username or profile URL");

    setError("");
    setLoading(true);
    setResult(null);
    setAiInsights(null);

    try {
      setLoadingStage("Fetching profile data...");
      const data = await fetchGitHubProfile(username);

      setLoadingStage("Computing scores...");
      const scores = computeScores(data);

      setResult({ data, scores });
      setLoading(false);

      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 200);

      // Start AI analysis in background
      setAiLoading(true);
      const ai = await getAIAnalysis(data, scores);
      setAiInsights(ai);
      setAiLoading(false);
    } catch (err) {
      setError(err.message || "Failed to analyze profile. Check the username and try again.");
      setLoading(false);
    }
  };

  const gradeLabel = (s) =>
    s >= 85 ? "Excellent" : s >= 70 ? "Strong" : s >= 50 ? "Average" : s >= 30 ? "Needs Work" : "Weak";

  const priorityColor = { high: "#f87171", medium: "#facc15", low: "#22d3ee" };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#06080d",
        color: "white",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap');
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes glow { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #06080d; }
        input::placeholder { color: rgba(255,255,255,0.25); }
        input:focus { outline: none; border-color: #22d3ee !important; }
        .fade-up { animation: fadeUp 0.6s ease-out forwards; }
        .stagger-1 { animation-delay: 0.1s; opacity: 0; }
        .stagger-2 { animation-delay: 0.2s; opacity: 0; }
        .stagger-3 { animation-delay: 0.3s; opacity: 0; }
        .stagger-4 { animation-delay: 0.4s; opacity: 0; }
        .stagger-5 { animation-delay: 0.5s; opacity: 0; }
      `}</style>

      {/* Ambient background */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          background:
            "radial-gradient(ellipse 80% 50% at 50% -20%, rgba(34,211,238,0.06) 0%, transparent 60%), radial-gradient(ellipse 60% 40% at 80% 100%, rgba(139,92,246,0.04) 0%, transparent 50%)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      <div style={{ position: "relative", zIndex: 1, maxWidth: 900, margin: "0 auto", padding: "0 20px" }}>
        {/* Header */}
        <header style={{ paddingTop: 60, paddingBottom: result ? 24 : 80, textAlign: "center" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 20,
              background: "rgba(34,211,238,0.08)",
              border: "1px solid rgba(34,211,238,0.15)",
              fontSize: 12,
              color: "#22d3ee",
              marginBottom: 24,
              fontFamily: "'JetBrains Mono', monospace",
              letterSpacing: 0.5,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22d3ee", animation: "glow 2s ease-in-out infinite" }} />
            AI-Powered Analysis
          </div>

          <h1
            style={{
              fontSize: result ? 28 : 44,
              fontWeight: 700,
              letterSpacing: -1.5,
              lineHeight: 1.1,
              marginBottom: 12,
              transition: "font-size 0.4s",
            }}
          >
            GitHub Portfolio
            <span style={{ color: "#22d3ee" }}> Analyzer</span>
          </h1>

          {!result && (
            <p
              style={{
                color: "rgba(255,255,255,0.4)",
                fontSize: 16,
                maxWidth: 480,
                margin: "0 auto 40px",
                lineHeight: 1.6,
              }}
            >
              See your GitHub the way recruiters do. Get a score, insights, and a clear roadmap to stand out.
            </p>
          )}

          {/* Search */}
          <div
            style={{
              display: "flex",
              gap: 10,
              maxWidth: 520,
              margin: "0 auto",
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !loading && analyze()}
              placeholder="github.com/username or just username"
              style={{
                flex: 1,
                padding: "14px 18px",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.1)",
                background: "rgba(255,255,255,0.03)",
                color: "white",
                fontSize: 15,
                fontFamily: "'JetBrains Mono', monospace",
              }}
            />
            <button
              onClick={analyze}
              disabled={loading}
              style={{
                padding: "14px 28px",
                borderRadius: 12,
                border: "none",
                background: loading ? "rgba(34,211,238,0.2)" : "#22d3ee",
                color: loading ? "#22d3ee" : "#06080d",
                fontSize: 14,
                fontWeight: 600,
                cursor: loading ? "wait" : "pointer",
                fontFamily: "'DM Sans', sans-serif",
                transition: "all 0.2s",
              }}
            >
              {loading ? "Analyzing..." : "Analyze"}
            </button>
          </div>

          {error && (
            <p style={{ color: "#f87171", fontSize: 13, marginTop: 12 }}>{error}</p>
          )}
        </header>

        {/* Loading */}
        {loading && (
          <div style={{ textAlign: "center", paddingBottom: 40 }}>
            <Spinner />
            <p
              style={{
                color: "rgba(255,255,255,0.4)",
                fontSize: 13,
                fontFamily: "'JetBrains Mono', monospace",
                marginTop: 12,
              }}
            >
              {loadingStage}
            </p>
          </div>
        )}

        {/* Results */}
        {result && (
          <div ref={resultRef} style={{ paddingBottom: 80, display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Profile Header */}
            <Card style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
              <div className="fade-up">
                <img
                  src={result.data.user.avatar_url}
                  alt=""
                  style={{ width: 64, height: 64, borderRadius: 16, border: "2px solid rgba(255,255,255,0.1)" }}
                />
              </div>
              <div className="fade-up stagger-1" style={{ flex: 1, minWidth: 200 }}>
                <h2 style={{ fontSize: 20, fontWeight: 600 }}>
                  {result.data.user.name || result.data.user.login}
                </h2>
                <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "'JetBrains Mono', monospace" }}>
                  @{result.data.user.login}
                  {result.data.user.location && ` · ${result.data.user.location}`}
                </p>
                {result.data.user.bio && (
                  <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, marginTop: 6 }}>
                    {result.data.user.bio}
                  </p>
                )}
              </div>
              <div className="fade-up stagger-2" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                {[
                  [result.data.user.public_repos, "Repos"],
                  [result.data.user.followers, "Followers"],
                  [result.scores.stats.totalStars, "Stars"],
                ].map(([val, label]) => (
                  <div key={label} style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 20, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace" }}>{val}</div>
                    <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 11, letterSpacing: 0.5 }}>{label}</div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Overall Score + Breakdown */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 20 }}>
              <Card
                className="fade-up stagger-2"
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}
              >
                <ScoreRing score={result.scores.overall} size={160} />
                <div style={{ textAlign: "center" }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color:
                        result.scores.overall >= 70
                          ? "#22d3ee"
                          : result.scores.overall >= 50
                          ? "#facc15"
                          : "#f87171",
                    }}
                  >
                    {gradeLabel(result.scores.overall)}
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 11, marginTop: 2 }}>
                    PORTFOLIO SCORE
                  </div>
                </div>
              </Card>

              <Card className="fade-up stagger-3">
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <ScoreBar label="Documentation" score={result.scores.documentation} icon="📄" />
                  <ScoreBar label="Activity & Consistency" score={result.scores.activity} icon="📊" />
                  <ScoreBar label="Code Quality & Structure" score={result.scores.codeQuality} icon="⚙️" />
                  <ScoreBar label="Impact & Reach" score={result.scores.impact} icon="🚀" />
                  <ScoreBar label="Technical Depth" score={result.scores.technicalDepth} icon="🧠" />
                </div>
              </Card>
            </div>

            {/* Languages */}
            {Object.keys(result.scores.languages).length > 0 && (
              <Card className="fade-up stagger-3">
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 14, color: "rgba(255,255,255,0.6)" }}>
                  Tech Stack
                </h3>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(result.scores.languages)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 12)
                    .map(([lang, bytes]) => (
                      <Badge key={lang} variant="lang">
                        {lang}{" "}
                        <span style={{ opacity: 0.5 }}>
                          {bytes > 1000000
                            ? `${(bytes / 1000000).toFixed(1)}MB`
                            : `${(bytes / 1000).toFixed(0)}KB`}
                        </span>
                      </Badge>
                    ))}
                </div>
              </Card>
            )}

            {/* AI Insights */}
            {aiLoading && (
              <Card>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Spinner />
                  <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 13 }}>
                    AI is analyzing your profile like a recruiter would...
                  </span>
                </div>
              </Card>
            )}

            {aiInsights && (
              <>
                {/* AI Headline */}
                <Card className="fade-up stagger-1" style={{ borderColor: "rgba(34,211,238,0.15)" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <span style={{ fontSize: 20 }}>🎯</span>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Recruiter Verdict</h3>
                      <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, lineHeight: 1.6 }}>
                        {aiInsights.headline}
                      </p>
                    </div>
                  </div>
                </Card>

                {/* Strengths & Red Flags */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                  <Card className="fade-up stagger-2">
                    <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 14, color: "#22d3ee" }}>
                      ✦ Strengths
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {aiInsights.strengths.map((s, i) => (
                        <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <span style={{ color: "#22d3ee", fontSize: 14, marginTop: 1 }}>→</span>
                          <span style={{ color: "rgba(255,255,255,0.65)", fontSize: 13, lineHeight: 1.5 }}>{s}</span>
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card className="fade-up stagger-3">
                    <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 14, color: "#f87171" }}>
                      ⚑ Red Flags
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {aiInsights.redFlags.map((f, i) => (
                        <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <span style={{ color: "#f87171", fontSize: 14, marginTop: 1 }}>→</span>
                          <span style={{ color: "rgba(255,255,255,0.65)", fontSize: 13, lineHeight: 1.5 }}>{f}</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>

                {/* Recommendations */}
                <Card className="fade-up stagger-4">
                  <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 16, color: "rgba(255,255,255,0.6)" }}>
                    Action Plan
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {aiInsights.recommendations.map((rec, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          gap: 14,
                          padding: 14,
                          borderRadius: 10,
                          background: "rgba(255,255,255,0.02)",
                          border: "1px solid rgba(255,255,255,0.04)",
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            background: "rgba(34,211,238,0.1)",
                            color: "#22d3ee",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 13,
                            fontWeight: 700,
                            fontFamily: "'JetBrains Mono', monospace",
                            flexShrink: 0,
                          }}
                        >
                          {i + 1}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                            <span style={{ fontSize: 14, fontWeight: 600 }}>{rec.title}</span>
                            <span
                              style={{
                                fontSize: 10,
                                padding: "2px 6px",
                                borderRadius: 4,
                                background: `${priorityColor[rec.priority]}15`,
                                color: priorityColor[rec.priority],
                                fontFamily: "'JetBrains Mono', monospace",
                                textTransform: "uppercase",
                                letterSpacing: 0.5,
                              }}
                            >
                              {rec.priority}
                            </span>
                          </div>
                          <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, lineHeight: 1.5 }}>
                            {rec.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Recruiter Takeaway */}
                <Card className="fade-up stagger-5" style={{ background: "rgba(139,92,246,0.04)", borderColor: "rgba(139,92,246,0.12)" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <span style={{ fontSize: 20 }}>👤</span>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 6, color: "#a78bfa" }}>
                        30-Second Recruiter Impression
                      </h3>
                      <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, lineHeight: 1.7 }}>
                        {aiInsights.recruiterTakeaway}
                      </p>
                    </div>
                  </div>
                </Card>
              </>
            )}

            {/* Top Repos */}
            <Card className="fade-up stagger-4">
              <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 16, color: "rgba(255,255,255,0.6)" }}>
                Repository Overview
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                {result.data.repoDetails.slice(0, 6).map((repo) => (
                  <div
                    key={repo.name}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.02)",
                      border: "1px solid rgba(255,255,255,0.04)",
                    }}
                  >
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        color: "#22d3ee",
                        textDecoration: "none",
                        fontSize: 13,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {repo.name}
                    </a>
                    <p
                      style={{
                        color: "rgba(255,255,255,0.4)",
                        fontSize: 12,
                        marginTop: 4,
                        lineHeight: 1.4,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {repo.description || "No description"}
                    </p>
                    <div style={{ display: "flex", gap: 10, marginTop: 8, fontSize: 11, color: "rgba(255,255,255,0.3)" }}>
                      <span>⭐ {repo.stargazers_count}</span>
                      <span>🍴 {repo.forks_count}</span>
                      <span>{repo.readmeContent ? "📄 README" : "⚠️ No README"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Footer */}
            <div style={{ textAlign: "center", padding: "20px 0", color: "rgba(255,255,255,0.2)", fontSize: 12 }}>
              Built for developers who want to stand out ·{" "}
              <a
                href={`https://github.com/${result.data.user.login}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "rgba(34,211,238,0.4)", textDecoration: "none" }}
              >
                View Profile ↗
              </a>
            </div>
          </div>
        )}

        {/* Empty State Footer */}
        {!result && !loading && (
          <div style={{ textAlign: "center", paddingTop: 40 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 16,
                maxWidth: 600,
                margin: "0 auto",
              }}
            >
              {[
                ["📊", "Portfolio Score", "5 dimensions analyzed"],
                ["🎯", "Recruiter View", "AI-powered insights"],
                ["🛤️", "Action Plan", "Prioritized next steps"],
              ].map(([icon, title, sub]) => (
                <div
                  key={title}
                  style={{
                    padding: 20,
                    borderRadius: 14,
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid rgba(255,255,255,0.05)",
                  }}
                >
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{icon}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{title}</div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{sub}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
