import { NextResponse } from 'next/server'
export async function GET() { return NextResponse.json({error:'این قابلیت حذف شده است'}, {status:410}) }
export const POST = GET
