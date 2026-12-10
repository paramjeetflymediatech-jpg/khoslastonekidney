import { NextResponse } from "next/server";
import { generateLlmsTxt } from "@/lib/llms";

export const dynamic = "force-dynamic";

export async function GET() {
  const body = await generateLlmsTxt();
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
