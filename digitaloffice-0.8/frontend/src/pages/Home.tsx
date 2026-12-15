import { Link } from 'react-router-dom';

const products = [
  {
    to: '/sheet',
    name: 'Sheet',
    color: 'bg-emerald-600',
    desc: 'Spreadsheets with formulas, formatting, multiple sheets. Open and save XLSX or CSV.',
  },
  {
    to: '/writer',
    name: 'Writer',
    color: 'bg-sky-600',
    desc: 'Rich documents with headings, lists, tables and images. Export DOCX or PDF.',
  },
  {
    to: '/pdf',
    name: 'PDF',
    color: 'bg-rose-600',
    desc: 'View, search, rotate, reorder, delete, merge and split PDF pages.',
  },
];

const tools = [
  ['GST Invoices', 'CGST/SGST/IGST, invoice numbering by financial year, credit notes, payments.'],
  ['Stock Register', 'Product master, opening stock, inward/outward, low-stock alerts, movement history.'],
  ['Sales & Expenses', 'Daily sales by cash or digital payment, expense categories, profit overview.'],
  ['Customers', 'Customer master with GSTIN and place of supply for correct tax calculation.'],
];

export default function Home() {
  return (
    <>
      <section className="bg-gradient-to-b from-indigo-50 to-white">
        <div className="mx-auto max-w-6xl px-4 py-14 text-center sm:py-20">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-indigo-600">Your Complete Digital Office</p>
          <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl md:text-5xl">
            Office tools and business records, right in your browser.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg">
            Create spreadsheets, documents and PDFs for free, with no sign-up. When you're ready, run GST invoices,
            stock and accounts for your shop or small business.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/sheet" className="rounded-md bg-indigo-600 px-5 py-3 font-medium text-white hover:bg-indigo-700">
              Start a spreadsheet
            </Link>
            <Link to="/login" className="rounded-md border border-slate-300 bg-white px-5 py-3 font-medium hover:bg-slate-50">
              Business tools
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="mb-6 text-xl font-semibold">Free office editors - no registration</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">
          {products.map((p) => (
            <Link key={p.to} to={p.to} className="group rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
              <span className={`inline-block rounded-md px-2.5 py-1 text-sm font-semibold text-white ${p.color}`}>{p.name}</span>
              <p className="mt-4 text-sm text-slate-600">{p.desc}</p>
              <span className="mt-4 inline-block text-sm font-medium text-indigo-600 group-hover:underline">Open {p.name} &rarr;</span>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Files you open here are processed in your browser and stay on your device unless you choose cloud storage.
        </p>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="mb-6 text-xl font-semibold">Small business management</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 sm:gap-5">
            {tools.map(([t, d]) => (
              <div key={t} className="rounded-xl border border-slate-200 p-5">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-2 text-sm text-slate-600">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8">
            <Link to="/pricing" className="text-sm font-medium text-indigo-600 hover:underline">See plans &rarr;</Link>
          </div>
        </div>
      </section>
    </>
  );
}
