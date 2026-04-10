// app/api/analyze-and-submit/route.js
import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { Resend } from 'resend';
import { supabase } from '@/lib/supabaseClient';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
const resend = new Resend(process.env.RESEND_API_KEY);
const MAX_VIOLATIONS = 5;

export async function POST(request) {
  try {
    const { token, transcript } = await request.json();
    
    const { data: record, error: fetchError } = await supabase
      .from('interviews')
      .select('job_title, hr_email, candidate_email, status')
      .eq('id', token)
      .single();
    
    if (fetchError || !record) {
      return NextResponse.json({ error: 'Interview not found.' }, { status: 404 });
    }
    if (record.status === 'completed') {
      return NextResponse.json({ error: 'This interview has already been completed.' }, { status: 400 });
    }

    const proctoringTerminationMessage = 'INTERVIEW TERMINATED DUE TO PROCTORING VIOLATIONS.';
    const wasTerminatedByProctoring = transcript.some(msg => msg.role === 'system' && msg.text === proctoringTerminationMessage);
    
    let feedbackHtml;

    if (wasTerminatedByProctoring) {
      feedbackHtml = `
        <div style="background-color: #fff0f0; border-left: 4px solid #f44336; padding: 16px; border-radius: 4px;">
          <h3 style="margin-top: 0; color: #d32f2f;">Interview Terminated</h3>
          <p>The candidate's interview session was automatically terminated after exceeding the maximum number of proctoring violations (${MAX_VIOLATIONS}).</p>
          <p><strong>Final Recommendation:</strong> <span style="font-weight: bold; color: #d32f2f;">Reject</span></p>
        </div>`;
    } else {
      const formattedTranscript = transcript.map(msg => `${msg.role === 'ai' ? 'Interviewer' : 'Candidate'}: ${msg.text}`).join('\n');
      const prompt = `
        You are an expert HR analyst and technical recruiter. Your task is to provide a detailed, professional feedback summary based on the following interview transcript for a candidate applying for the role of "${record.job_title}".
        
        Your response MUST be in well-formatted HTML. Do not include \`\`\`html or any other markdown. Your entire response should be a single block of HTML that can be directly embedded in an email.
        
        The feedback summary should include the following sections, using <h4> for section titles and <ul>/<li> for lists:
        1.  <h4>Overall Summary</h4><p>A brief 2-3 sentence paragraph summarizing the candidate's performance, communication style, and technical depth.</p>
        2.  <h4>Competency Scores</h4><ul><li><strong>Communication Skills:</strong> [score]/10</li><li><strong>Technical Knowledge:</strong> [score]/10 based on their answers</li><li><strong>Problem-Solving Approach:</strong> [score]/10</li></ul>
        3.  <h4>Strengths</h4><ul><li>[A key strength]</li><li>[Another key strength]</li></ul>
        4.  <h4>Areas for Improvement</h4><ul><li>[A constructive area for improvement]</li></ul>
        5.  <h4>Final Recommendation</h4><p><strong>[Your final verdict, which must be one of: "Strongly Recommend", "Recommend", "Proceed with Caution", or "Not a Fit"]</strong></p>

        Transcript:
        ---
        ${formattedTranscript}
        ---
      `;
      const result = await model.generateContent(prompt);
      feedbackHtml = (await result.response).text();
    }
    
    const { error: updateError } = await supabase
      .from('interviews')
      .update({
        status: 'completed',
        transcript: transcript,
        feedback: feedbackHtml,
      })
      .eq('id', token);

    if (updateError) {
      console.error("Supabase update error:", updateError);
      throw new Error("Failed to save interview results to the database.");
    }

    await resend.emails.send({
      from: 'Quantix AI Reports <onboarding@resend.dev>',
      to: record.hr_email,
      subject: `Interview Report: ${record.candidate_email} for ${record.job_title}`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 680px; margin: 20px auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
            <h1 style="color: #4a00e0;">Interview Report</h1>
            <p>The AI-powered screening for candidate <strong>${record.candidate_email}</strong> for the <strong>${record.job_title}</strong> role is complete.</p>
            <hr style="border: 0; border-top: 1px solid #eee;">
            <h2 style="color: #333;">AI-Generated Feedback Summary</h2>
            <div style="background-color: #fcfcff; border: 1px solid #e0e0ff; padding: 20px; border-radius: 8px;">
              ${feedbackHtml}
            </div>
            <hr style="border: 0; border-top: 1px solid #eee; margin-top: 25px;">
            <h3 style="color: #333;">Full Interview Transcript</h3>
            <div style="background-color: #f9f9f9; border-radius: 8px; padding: 15px; font-size: 14px; max-height: 400px; overflow-y: auto;">
              ${transcript.map(msg => `
                <p style="margin: 8px 0;">
                  <strong style="color: ${msg.role === 'ai' ? '#4a00e0' : '#333'};">${msg.role === 'ai' ? 'AI Interviewer' : 'Candidate'}:</strong>
                  ${msg.text}
                </p>`).join('')}
            </div>
            <p style="font-size: 12px; color: #888; text-align: center; margin-top: 20px;">This is an automated report generated by Quantix AI.</p>
          </div>
        </div>
      `,
    });

    return NextResponse.json({ message: 'Analysis complete. Feedback has been sent to the HR manager.' });

  } catch (error) {
    console.error('Submission Error:', error);
    return NextResponse.json({ error: 'Failed to process the interview submission.' }, { status: 500 });
  }
}