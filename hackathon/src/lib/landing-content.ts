/**
 * Landing-page copy. Items marked `placeholder: true` are stand-ins until the organisers
 * confirm them — they render with a "To be confirmed" tag so nobody mistakes them for final.
 */

export const SCHEDULE = [
  { when: "10 Dec 2026", title: "Registration opens", detail: "Form your team and register online.", placeholder: false },
  { when: "20 Jan 2027", title: "Registration & idea abstracts close", detail: "Submit your team's idea abstract for Round 1.", placeholder: true },
  { when: "29 Jan · 9:00 AM", title: "Opening & hacking begins", detail: "Check in at the gate with your QR pass. The 24-hour clock starts.", placeholder: false },
  { when: "29 Jan · 8:00 PM", title: "Mid-point review", detail: "Mentors and judges review your prototype.", placeholder: true },
  { when: "30 Jan · 5:00 AM", title: "Code freeze", detail: "Final submissions lock at 7:00 AM.", placeholder: true },
  { when: "30 Jan · 9:00 AM", title: "Finale & results", detail: "Live pitches from finalists, then the winners are announced.", placeholder: true },
];

export const PRIZES = [
  { place: "1st", title: "Winner", detail: "To be announced", placeholder: true },
  { place: "2nd", title: "Runner-up", detail: "To be announced", placeholder: true },
  { place: "3rd", title: "Second runner-up", detail: "To be announced", placeholder: true },
  { place: "★", title: "Track winners", detail: "Best team in each track", placeholder: true },
];

export const FAQS = [
  {
    q: "Who can take part?",
    a: "College students and young innovators. Teams register online, and every member signs in with their own email.",
    placeholder: true,
  },
  { q: "How big can a team be?", a: "It depends on the track — the size is shown on each track below. Most tracks allow up to 4 members.", placeholder: false },
  {
    q: "How much does it cost?",
    a: "Each track lists its fee — either per team or per member — plus GST. Meals, the overnight rest area and T-shirts are optional add-ons you choose at checkout.",
    placeholder: false,
  },
  { q: "Do we have to stay overnight?", a: "It's a 24-hour hackathon, so teams build through the night. A rest area is available as an add-on.", placeholder: false },
  {
    q: "How do we pay?",
    a: "Securely on this site through Razorpay — UPI, cards or netbanking. Your team lead pays once for the whole team and gets a PDF receipt for college reimbursement.",
    placeholder: false,
  },
  { q: "What should we bring?", a: "Laptops, chargers, any hardware you need, and your college ID. Your QR pass is on your dashboard.", placeholder: false },
  { q: "Can we get a refund?", a: "The refund policy will be published by the organisers before registration opens.", placeholder: true },
];

export const CONTACT_EMAIL = "yrc@eec.srmrmp.edu.in";
