import { NextResponse } from "next/server";
import { defaultModel, serverProvider } from "../../../lib/providers";

export const dynamic = "force-dynamic";

export function GET() {
  const p = serverProvider();
  return NextResponse.json({
    serverAi: !!p,
    provider: p,
    model: p ? defaultModel(p) : null,
    passcodeRequired: !!(process.env.CLASS_PASSCODE && process.env.CLASS_PASSCODE.trim()),
  });
}
