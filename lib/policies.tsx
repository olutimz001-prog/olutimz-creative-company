import Link from "next/link";
import { APP_NAME, formatBytes } from "./config";
import { contactEmail } from "./contact";
import { cardsReady } from "./paystack";
import { getPlan } from "./plans";

/*
 * The words of the Privacy and Terms pages. They describe what the code really does,
 * so change them together with it, and update the date.
 */
export const UPDATED = "2026-12-30";

export type Section = { title: string; body: React.ReactNode };

function Contact() {
  const email = contactEmail();
  return email ? <>Write to <a href={`mailto:${email}`}>{email}</a>.</> : <>Reply to any email this site has sent you.</>;
}

export const privacy = (): Section[] => [
  {
    title: "Who we are",
    body: <p>{APP_NAME} runs this website. We decide how photographers&apos; account details are used. Each photographer decides what goes into their galleries and who sees it, and we store it for them.</p>,
  },
  {
    title: "If you are a photographer",
    body: (
      <>
        <p>We keep:</p>
        <ul>
          <li>your name or studio name, your email address, and your password in a scrambled form we can&apos;t read</li>
          <li>your galleries, with the photos, videos and words you add</li>
          <li>your plan, your payments, and the picture you send as proof of a bank transfer</li>
          {cardsReady() && <li>if you pay by card: the card type, its last four digits and its expiry date. We never see or keep the full number.</li>}
        </ul>
        <p>We use these to run your account, show your galleries to your clients, check payments, and email you about your account.</p>
        <p>The Auto button on the design page looks for faces in your cover photo, to place it well. This happens on our own server, only when you press it. It can&apos;t tell who anyone is.</p>
      </>
    ),
  },
  {
    title: "If you are a client opening a gallery",
    body: (
      <>
        <p>You don&apos;t need an account. If you like or download a picture, we save which one and when. If the photographer asks for your email before the gallery opens, we save that too.</p>
        <p>The photographer who shared the gallery can see this. We don&apos;t use your email for anything else.</p>
      </>
    ),
  },
  {
    title: "If you are in a photo or video",
    body: <p>Ask the photographer first, because they chose to share it. If they don&apos;t help, contact us and we will look into it.</p>,
  },
  {
    title: "Who can see a gallery",
    body: (
      <>
        <p>Anyone with the link can open a shared gallery, unless the photographer adds a password. The people who run {APP_NAME} can also open galleries, to help with problems and deal with complaints.</p>
        <p>Downloads are the original files. They may include details the camera saved, such as the date and the place.</p>
      </>
    ),
  },
  {
    title: "Companies that help us",
    body: (
      <>
        <p>Cloudflare stores photos and videos. Google sends our emails through Gmail. {cardsReady() && "Paystack takes card payments, and gets your email address and card details. "}They may keep information outside Nigeria.</p>
        <p>We don&apos;t sell your information, and there are no adverts or tracking tools on this site.</p>
      </>
    ),
  },
  {
    title: "Cookies",
    body: (
      <>
        <p>Cookies are small notes your browser keeps for us. We only use them to make the site work:</p>
        <ul>
          <li>to keep you logged in, for 30 days</li>
          <li>to remember that you typed a gallery&apos;s password, for 30 days</li>
          <li>to remember your likes in a gallery, for one year</li>
          <li>to remember whether you chose naira or dollars, for one year</li>
        </ul>
      </>
    ),
  },
  {
    title: "How long we keep things",
    body: (
      <>
        <p>We keep account details and payment records while the account is open. Photos and videos stay until the photographer deletes them, or until two months after they stop paying for the space. Deleting a gallery also deletes its likes, downloads and client emails.</p>
        <p>To stop people guessing passwords or flooding the site, we remember internet addresses for about an hour. We don&apos;t save them.</p>
        <p>We make a backup every day of everything except photos and videos. Deleted details can stay in those backups for about two weeks.</p>
      </>
    ),
  },
  {
    title: "Your rights",
    body: (
      <>
        <p>You can ask us for a copy of your information, to correct it, to delete it, to move it somewhere else, or to stop using it. If you agreed to something, you can change your mind. We may need to keep some records if the law says so.</p>
        <p>If you are unhappy with our answer, you can complain to the <a href="https://ndpc.gov.ng">Nigeria Data Protection Commission</a>.</p>
      </>
    ),
  },
  { title: "Contact us", body: <p><Contact /></p> },
];

export const terms = (): Section[] => {
  const free = formatBytes(getPlan("free").storage);
  return [
    {
      title: "Using this site",
      body: <p>These terms are between you and {APP_NAME}. By creating an account or using the site, you agree to them. You must be 18 or older to have an account.</p>,
    },
    {
      title: "Your account",
      body: <p>Use an email address that is yours, and keep your password private. You are responsible for what happens in your account. Tell us quickly if you think someone else is using it.</p>,
    },
    {
      title: "Your photos and videos stay yours",
      body: <p>You keep all your rights. You only allow us to store your files, make smaller copies of them, and show them to the people you share them with. We won&apos;t use them in our own adverts unless you agree first.</p>,
    },
    {
      title: "What you can upload",
      body: (
        <>
          <p>Only upload work you have the right to share. Make sure the people in it have agreed, and that a parent or guardian has agreed for anyone under 18.</p>
          <p>Don&apos;t upload anything illegal, anything that sexualises or harms children, private pictures shared without permission, or files meant to damage computers. Don&apos;t try to break into the site or into other people&apos;s galleries.</p>
        </>
      ),
    },
    {
      title: "Sharing with clients",
      body: <p>You choose who gets your link, whether there is a password, and whether clients can download. If you ask clients for their email, only use it for reasons they would expect.</p>,
    },
    {
      title: "Plans and payment",
      body: (
        <>
          <p>Prices are on the <Link href="/pricing">pricing page</Link>, and each payment covers one month. {cardsReady() ? "If you pay by card, your plan starts straight away. If you pay by bank transfer, it starts when we confirm that your money has arrived." : "Your plan starts when we confirm that your money has arrived."} {!cardsReady() && "We don't take money automatically."}</p>
          {cardsReady() && <p>If you add a card, you allow us to charge the price of your plan to it every month, in naira, until you cancel or remove the card. We email you a few days before. If a payment fails, we may try up to three times.</p>}
          <p>New accounts start on a free trial, and you only pay if you choose a plan. Dollar prices can change with the exchange rate.</p>
          <p>If a month ends and you haven&apos;t paid, you can&apos;t upload anything new until you do. Your clients&apos; links keep working.</p>
          <p>If you have more files than your plan allows, or more than {free} when you stop paying, we keep all of them for two months. We email you before that time ends. Then we delete the oldest files that don&apos;t fit, and we can&apos;t get them back.</p>
        </>
      ),
    },
    {
      title: "Changing or cancelling",
      body: <p>If you change to another paid plan, days you already paid for are added to the new plan as days worth the same amount. You can cancel at any time on the pricing page, and we stop charging your card. Your account goes straight back to the free trial, with {free} of storage, and you lose any days left in that month. If you have more than {free}, you need to remove some files before you can upload again, and the two months above begin.</p>,
    },
    {
      title: "If someone breaks these terms",
      body: <p>We may suspend an account that breaks these terms or the law. Its owner can&apos;t log in, and its galleries go offline.</p>,
    },
    {
      title: "Keep your own copies",
      body: <p>We work to keep the site running and your files safe, but we can&apos;t promise that nothing will ever go wrong. Always keep your own copy of your work. Nothing in these terms takes away rights that the law gives you.</p>,
    },
    {
      title: "Changes and the law",
      body: <p>If we change these terms, we will put the new version and its date on this page. The laws of Nigeria apply.</p>,
    },
    { title: "Contact us", body: <p><Contact /> Our <Link href="/privacy">privacy page</Link> explains how we handle information.</p> },
  ];
};