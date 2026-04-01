"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import jsQR from "jsqr";

interface UpiData {
    upiId: string;
    name?: string;
    amount?: string;
    note?: string;
    rawData: string;
}

type Status = "idle" | "scanning" | "success" | "error";

function parseUpiQR(rawData: string): UpiData | null {
    // UPI deep link format: upi://pay?pa=upiid@bank&pn=Name&am=amount&tn=note
    // Also handle raw UPI IDs: something@bank
    const upiRegex = /^[a-zA-Z0-9._\-+]+@[a-zA-Z0-9]+$/;

    if (rawData.startsWith("upi://") || rawData.startsWith("UPI://")) {
        const url = rawData.replace(/^UPI:\/\//i, "upi://");
        try {
            const params = new URLSearchParams(url.split("?")[1] || "");
            const pa = params.get("pa"); // Payment Address (UPI ID)
            if (!pa) return null;
            return {
                upiId: pa,
                name: params.get("pn") || undefined,
                amount: params.get("am") || undefined,
                note: params.get("tn") || params.get("tr") || undefined,
                rawData,
            };
        } catch {
            return null;
        }
    }

    // Bare UPI ID
    if (upiRegex.test(rawData.trim())) {
        return { upiId: rawData.trim(), rawData };
    }

    // Sometimes QR contains JSON or other formats with UPI id
    const paMatch = rawData.match(/pa=([a-zA-Z0-9._\-+]+@[a-zA-Z0-9]+)/i);
    if (paMatch) {
        return { upiId: paMatch[1], rawData };
    }

    return null;
}

export default function UpiScanner() {
    const [status, setStatus] = useState<Status>("idle");
    const [upiData, setUpiData] = useState<UpiData | null>(null);
    const [errorMsg, setErrorMsg] = useState("");
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [copied, setCopied] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const processImage = useCallback((file: File) => {
        if (!file.type.startsWith("image/")) {
            setStatus("error");
            setErrorMsg("Please upload a valid image file (PNG, JPG, WEBP, etc.)");
            return;
        }

        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
        setStatus("scanning");
        setUpiData(null);
        setErrorMsg("");

        const img = new Image();
        img.onload = () => {
            const canvas = canvasRef.current;
            if (!canvas) return;

            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            ctx.drawImage(img, 0, 0);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "dontInvert",
            });

            if (!code) {
                // Try inverted
                const codeInverted = jsQR(imageData.data, imageData.width, imageData.height, {
                    inversionAttempts: "onlyInvert",
                });
                if (!codeInverted) {
                    setStatus("error");
                    setErrorMsg(
                        "No QR code detected in this image. Please ensure the QR code is clearly visible, not blurry, and fully within the frame."
                    );
                    return;
                }

                const parsedInv = parseUpiQR(codeInverted.data);
                if (!parsedInv) {
                    setStatus("error");
                    setErrorMsg(
                        `QR code found but it does not appear to be a UPI QR code. Decoded content: "${codeInverted.data.slice(0, 80)}..."`
                    );
                    return;
                }
                setUpiData(parsedInv);
                setStatus("success");
                return;
            }

            const parsed = parseUpiQR(code.data);
            if (!parsed) {
                setStatus("error");
                setErrorMsg(
                    `QR code found but it does not appear to be a UPI QR code. Decoded content: "${code.data.slice(0, 80)}..."`
                );
                return;
            }

            setUpiData(parsed);
            setStatus("success");
        };

        img.onerror = () => {
            setStatus("error");
            setErrorMsg("Failed to load the image. Please try a different file.");
        };

        img.src = url;
    }, []);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) processImage(file);
        // Reset input so same file can be re-uploaded
        e.target.value = "";
    };

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) processImage(file);
        },
        [processImage]
    );

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => setIsDragging(false);

    const handleCopy = async () => {
        if (!upiData?.upiId) return;
        try {
            await navigator.clipboard.writeText(upiData.upiId);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            // Fallback
            const el = document.createElement("textarea");
            el.value = upiData.upiId;
            document.body.appendChild(el);
            el.select();
            document.execCommand("copy");
            document.body.removeChild(el);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        }
    };

    const handleReset = () => {
        setStatus("idle");
        setUpiData(null);
        setErrorMsg("");
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
        setCopied(false);
    };

    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    return (
        <>
            <div className="page-wrapper">
                {/* Header */}
                <header className="header">
                    <div className="header-badge">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M3 11h8V3H3m0 18h8v-8H3m10 8h8v-8h-8m0-10v8h8V3h-8z" />
                        </svg>
                        UPI QR Scanner
                    </div>
                    <h1 className="header-title">Extract UPI ID<br />from any QR Code</h1>
                    <p className="header-subtitle">
                        Upload a QR code from GPay, PhonePe, Paytm, BHIM, or any UPI app and get the UPI ID instantly.
                    </p>
                </header>

                {/* Main card */}
                <main className="main-card">
                    {/* Hidden canvas for processing */}
                    <canvas ref={canvasRef} style={{ display: "none" }} />

                    {/* Hidden file input */}
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        style={{ display: "none" }}
                        id="qr-file-input"
                    />

                    {/* Upload zone — shown when idle */}
                    {status === "idle" && (
                        <div
                            className={`upload-zone ${isDragging ? "dragging" : ""}`}
                            onDrop={handleDrop}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <div className="upload-icon-wrapper">
                                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="3" y="3" width="7" height="7" rx="1" />
                                    <rect x="14" y="3" width="7" height="7" rx="1" />
                                    <rect x="3" y="14" width="7" height="7" rx="1" />
                                    <rect x="14" y="14" width="3" height="3" rx="0.5" />
                                    <rect x="19" y="14" width="2" height="2" rx="0.5" />
                                    <rect x="14" y="19" width="2" height="2" rx="0.5" />
                                    <rect x="18" y="19" width="3" height="2" rx="0.5" />
                                </svg>
                            </div>
                            <p className="upload-zone-title">Drop your QR code here</p>
                            <p className="upload-zone-subtitle">or click to browse — PNG, JPG, WEBP supported</p>
                            <button className="upload-btn" type="button">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                    <polyline points="17 8 12 3 7 8" />
                                    <line x1="12" y1="3" x2="12" y2="15" />
                                </svg>
                                Choose QR Image
                            </button>
                        </div>
                    )}

                    {/* Preview + scanning state */}
                    {(status === "scanning" || status === "success" || status === "error") && previewUrl && (
                        <div className="preview-container">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={previewUrl} alt="Uploaded QR Code" className="preview-image" />

                            {/* Scanning overlay */}
                            {status === "scanning" && (
                                <div className="scan-overlay">
                                    <div className="scan-line-container">
                                        <div className="scan-line" />
                                    </div>
                                    <div className="scan-corners">
                                        <div className="scan-corner tl" />
                                        <div className="scan-corner tr" />
                                        <div className="scan-corner bl" />
                                        <div className="scan-corner br" />
                                    </div>
                                    <div className="spinner" />
                                    <span className="scanning-text">Scanning QR Code...</span>
                                </div>
                            )}

                            {/* Change image button */}
                            {status !== "scanning" && (
                                <button className="change-btn" onClick={handleReset}>
                                    ✕ Clear
                                </button>
                            )}
                        </div>
                    )}

                    {/* Success Result */}
                    {status === "success" && upiData && (
                        <>
                            <div className="result-card success-glow">
                                <div className="result-label">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                    UPI ID Detected
                                </div>

                                <div className="result-upi">
                                    <span className="result-upi-text">{upiData.upiId}</span>
                                    <button
                                        className={`copy-btn ${copied ? "copied" : ""}`}
                                        onClick={handleCopy}
                                        id="copy-upi-btn"
                                    >
                                        {copied ? (
                                            <>
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12" />
                                                </svg>
                                                Copied!
                                            </>
                                        ) : (
                                            <>
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                                </svg>
                                                Copy ID
                                            </>
                                        )}
                                    </button>
                                </div>

                                {/* Extra info tags */}
                                {(upiData.name || upiData.amount || upiData.note) && (
                                    <div className="result-extra">
                                        {upiData.name && (
                                            <span className="result-tag">
                                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                                                <strong>{upiData.name}</strong>
                                            </span>
                                        )}
                                        {upiData.amount && (
                                            <span className="result-tag">
                                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                                                ₹<strong>{upiData.amount}</strong>
                                            </span>
                                        )}
                                        {upiData.note && (
                                            <span className="result-tag">
                                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                                                <strong>{upiData.note}</strong>
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            <button className="try-again-btn" onClick={handleReset}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
                                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                                </svg>
                                Scan Another QR Code
                            </button>
                        </>
                    )}

                    {/* Error state */}
                    {status === "error" && (
                        <>
                            <div className="error-card">
                                <div className="error-icon">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="10" />
                                        <line x1="12" y1="8" x2="12" y2="12" />
                                        <line x1="12" y1="16" x2="12.01" y2="16" />
                                    </svg>
                                </div>
                                <div>
                                    <p className="error-title">Scanning Failed</p>
                                    <p className="error-msg">{errorMsg}</p>
                                </div>
                            </div>

                            <button className="try-again-btn" onClick={handleReset} style={{ marginTop: "16px" }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
                                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                                </svg>
                                Try a Different Image
                            </button>
                        </>
                    )}

                    {/* Tips */}
                    {status === "idle" && (
                        <div className="tips-section">
                            <p className="tips-title">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#8b5cf6" }}>
                                    <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                                </svg>
                                Tips for best results
                            </p>
                            <ul className="tips-list">
                                <li><span className="tip-dot"></span>Ensure the QR code is clearly visible and not blurry</li>
                                <li><span className="tip-dot"></span>The whole QR code should be in the image frame</li>
                                <li><span className="tip-dot"></span>Good lighting and no glare on the QR code</li>
                                <li><span className="tip-dot"></span>Works with screenshots from any UPI payment app</li>
                            </ul>
                        </div>
                    )}
                </main>

                {/* Supported apps */}
                <section className="apps-section">
                    <p className="apps-title">Works with all UPI Apps</p>
                    <div className="apps-grid">
                        {[
                            { name: "Google Pay", emoji: "📱" },
                            { name: "PhonePe", emoji: "💜" },
                            { name: "Paytm", emoji: "💙" },
                            { name: "BHIM", emoji: "🇮🇳" },
                            { name: "Amazon Pay", emoji: "🛒" },
                            { name: "WhatsApp Pay", emoji: "💬" },
                        ].map((app) => (
                            <div className="app-chip" key={app.name}>
                                <span className="app-emoji">{app.emoji}</span>
                                {app.name}
                            </div>
                        ))}
                    </div>
                </section>

                {/* Footer */}
                <footer className="footer">
                    <p>🔒 All processing happens locally in your browser — no data is uploaded to any server.</p>
                </footer>
            </div>
        </>
    );
}
