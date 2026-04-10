// app/api/schedule/route.js
import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { Resend } from 'resend';
import { supabase } from '@/lib/supabaseClient'; // Import your Supabase client

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(request) {
  try {
    const { candidateEmail, hrEmail, jobTitle, companyName } = await request.json();

    if (!candidateEmail || !hrEmail || !jobTitle) {
      return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 });
    }
    
    const token = randomUUID();
    const interviewLink = `${process.env.NEXT_PUBLIC_BASE_URL}/interviews/${token}`;

    // --- Supabase Logic: Insert a new record ---
    const { error } = await supabase
      .from('interviews')
      .insert({
        id: token,
        candidate_email: candidateEmail,
        hr_email: hrEmail,
        job_title: jobTitle,
        company_name: companyName || "the hiring team",
      });

    if (error) {
      console.error("Supabase insert error:", error);
      throw new Error("Failed to save the interview record to the database.");
    }
    // --- End Supabase Logic ---

    await resend.emails.send({
      from: `"${companyName || 'Quantix AI Recruiter'}" <onboarding@resend.dev>`,
      to: candidateEmail,
      reply_to: hrEmail,
      subject: `Interview Invitation: ${jobTitle} at ${companyName || 'your company'}`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 600px; margin: 20px auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
            <h1 style="color: #4a00e0;">Interview Invitation</h1>
            <p>Hello,</p>
            <p>You have been invited to complete a preliminary AI-powered interview for the <strong>${jobTitle}</strong> position with ${companyName || 'the hiring team'}.</p>
            <p>This automated interview will help us understand your skills and experience better. Please find a quiet place where you will not be disturbed for approximately 15 minutes.</p>
            <p style="text-align: center; margin: 30px 0;">
              <a href="${interviewLink}" style="padding: 14px 24px; background-color: #7c3aed; color: white; text-decoration: none; border-radius: 8px; font-weight: bold;">Start Your Interview</a>
            </p>
            <p>If the button does not work, please copy and paste this URL into your browser:</p>
            <p style="word-break: break-all; color: #007bff;">${interviewLink}</p>
            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
            <p>If you have any questions regarding the role or the scheduling, please reply directly to this email to reach the hiring manager at <strong>${hrEmail}</strong>.</p>
            <p>Best of luck!</p>
            <p><em>The Quantix AI Team</em></p>
          </div>
        </div>
      `,
    });

    return NextResponse.json({ message: 'Interview scheduled and invitation sent!', token });

  } catch (error) {
    console.error('Scheduling Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to schedule interview.' }, { status: 500 });
  }
}