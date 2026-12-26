"use client";
import { useState, useRef, useEffect } from "react";
import { Faces } from "./Motion";
import { Copy, Check } from "lucide-react";

export default function CopyEmail({ email }: { email: string }) {
  const [copied,setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(()=>setCopied(false),2000);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById("email")!);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      if(document.execCommand("copy")){
        setCopied(true);
        timer.current = window.setTimeout(()=>setCopied(false),2000);
      }
    }
  }
  return <button className="button outline copy" onClick={copy} aria-live="polite">
    <Faces>{copied ? <Check/> : <Copy/>}{copied?"Copied":"Copy email"}</Faces>
  </button>;
}
