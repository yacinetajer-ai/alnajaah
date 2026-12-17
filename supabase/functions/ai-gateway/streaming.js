export function normalizeProviderStream(body, providerType, requestSignal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const extract = (value) => {
    if (providerType === "openai_compatible" || providerType === "nvidia") {
      const delta = value?.choices?.[0]?.delta?.content ?? value?.choices?.[0]?.message?.content ?? "";
      return typeof delta === "string"
        ? delta
        : Array.isArray(delta) ? delta.map((part) => part?.text || "").join("") : "";
    }
    if (providerType === "anthropic") {
      return value?.type === "content_block_delta" && value?.delta?.type === "text_delta"
        ? String(value.delta.text || "")
        : "";
    }
    if (providerType === "google_gemini") {
      return (value?.candidates?.[0]?.content?.parts || [])
        .map((part) => String(part?.text || ""))
        .join("");
    }
    const delta = value?.response ?? value?.result?.response ?? value?.output_text ?? "";
    return typeof delta === "string" ? delta : "";
  };

  return new ReadableStream({
    async start(controller) {
      let pending = "";
      let upstreamComplete = false;
      const emit = (line) => {
        if (!line.startsWith("data:")) return;
        const raw = line.slice(5).trim();
        if (!raw) return;
        if (raw === "[DONE]") { upstreamComplete = true; return; }
        let value;
        try { value = JSON.parse(raw); } catch { return; }
        if (providerType === "anthropic" && value?.type === "message_stop") upstreamComplete = true;
        if (providerType === "google_gemini" && (value?.candidates || []).some((candidate) => !!candidate?.finishReason)) upstreamComplete = true;
        if (providerType === "cloudflare_workers_ai" && (value?.done === true || value?.is_final === true || !!value?.finish_reason)) upstreamComplete = true;
        const delta = extract(value);
        if (delta) controller.enqueue(encoder.encode("data: " + JSON.stringify({ delta }) + "\n\n"));
      };

      try {
        while (true) {
          if (requestSignal?.aborted) throw new DOMException("Request aborted", "AbortError");
          const { value, done } = await reader.read();
          pending += decoder.decode(value || new Uint8Array(), { stream: !done });
          const lines = pending.split(/\r?\n/);
          pending = lines.pop() || "";
          for (const line of lines) emit(line);
          if (done) break;
        }
        if (pending) emit(pending);
        if (!upstreamComplete && providerType !== "cloudflare_workers_ai") {
          controller.enqueue(encoder.encode("data: " + JSON.stringify({ partial: true }) + "\n\n"));
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      } catch (error) {
        controller.error(error);
      } finally {
        try { reader.releaseLock(); } catch {}
      }
    },
    async cancel(reason) {
      try { await reader.cancel(reason); } catch {}
    }
  });
}

export function streamResponse(stream, headers, model, provider, fallback, personal = false) {
  return new Response(stream, {
    status: 200,
    headers: {
      ...headers,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      "X-AI-Model": model,
      "X-AI-Provider": provider,
      "X-AI-Fallback": fallback ? "true" : "false",
      "X-AI-Personal": personal ? "true" : "false"
    }
  });
}
