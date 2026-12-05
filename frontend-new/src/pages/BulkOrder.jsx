import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { toast } from 'react-toastify';
import apiInstance from '../utils/axios';

const WHATSAPP_NUMBER = '919994005696';

const BENEFITS = [
  { title: 'Colleges & fests', desc: 'Department tees, hostel merch, cultural & sports teams.' },
  { title: 'Companies & startups', desc: 'Branded tees for teams, events and corporate gifting.' },
  { title: 'Events & groups', desc: 'Reunions, weddings, trips and community drives.' },
];

const BulkOrder = () => {
  const [form, setForm] = useState({
    name: '', phone: '', email: '', organization: '',
    quantity: '', productType: 'Oversized T-shirt', message: '',
  });
  const [loading, setLoading] = useState(false);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !form.quantity) {
      toast.error('Please fill name, phone and quantity.');
      return;
    }
    if (Number(form.quantity) < 20) {
      toast.error('Bulk orders start from 20 pieces.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiInstance.post('/bulk/enquiry', form);
      if (res.data?.success) {
        toast.success(res.data.message || 'Enquiry sent! We will contact you soon.');
        setForm({ name: '', phone: '', email: '', organization: '', quantity: '', productType: 'Oversized T-shirt', message: '' });
      } else {
        toast.error(res.data?.message || 'Could not send enquiry.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Something went wrong. Please try WhatsApp.');
    } finally {
      setLoading(false);
    }
  };

  const whatsappText = encodeURIComponent(
    `Hi Ink Dapper, I'd like a bulk order quote.\nQuantity: ${form.quantity || '(e.g. 50)'}\nProduct: ${form.productType}\nOrganization: ${form.organization || '-'}`
  );

  const inputCls = 'w-full rounded-xl px-4 py-3 text-sm text-slate-100 bg-white/[0.03] border border-slate-700 focus:border-orange-500 focus:outline-none transition-colors placeholder:text-slate-600';

  return (
    <div className='min-h-screen ragged-section' style={{ background: '#0d0d0e' }}>
      <Helmet>
        <title>Bulk & Custom T-Shirt Orders | Ink Dapper</title>
        <meta name='description' content='Bulk and custom t-shirt printing for colleges, companies, events and teams. Oversized tees, acid wash and custom prints from 20 pieces. Get a quote from Ink Dapper, Vellore.' />
        <link rel='canonical' href='https://www.inkdapper.com/bulk' />
        <meta property='og:title' content='Bulk & Custom T-Shirt Orders | Ink Dapper' />
        <meta property='og:description' content='Custom tees for colleges, teams and companies. From 20 pieces. Get a quote.' />
        <meta property='og:image' content='https://www.inkdapper.com/og-image.jpg' />
      </Helmet>

      <div className='ragged-noise' />

      <div className='relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16'>
        {/* Header */}
        <div className='text-center mb-10 md:mb-14'>
          <span className='inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.2em] text-orange-400' style={{ background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.2)' }}>
            <span className='w-1.5 h-1.5 rounded-full bg-orange-500' /> Bulk & Custom
          </span>
          <h1 className='ragged-title mt-4' style={{ fontSize: 'clamp(2rem, 6vw, 3.4rem)' }}>Order in bulk, save big</h1>
          <p className='max-w-xl mx-auto mt-3 text-sm sm:text-base text-slate-400 leading-relaxed'>
            Custom printed tees for colleges, teams, startups and events. Premium quality, your design, delivered across India. Orders start from 20 pieces.
          </p>
        </div>

        {/* Benefit cards */}
        <div className='grid sm:grid-cols-3 gap-4 mb-10 md:mb-14'>
          {BENEFITS.map((b) => (
            <div key={b.title} className='rounded-2xl p-5' style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(249,115,22,0.15)' }}>
              <h3 className='text-slate-200 font-bold mb-1' style={{ fontFamily: "'Bebas Neue', sans-serif", letterSpacing: '0.06em', fontSize: '1.05rem' }}>{b.title}</h3>
              <p className='text-xs text-slate-500 leading-relaxed'>{b.desc}</p>
            </div>
          ))}
        </div>

        <div className='grid lg:grid-cols-2 gap-8 lg:gap-12 items-start'>
          {/* Form */}
          <form onSubmit={handleSubmit} className='rounded-2xl p-6 sm:p-7 flex flex-col gap-4' style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(249,115,22,0.18)' }}>
            <h2 className='text-slate-100 text-lg font-bold'>Get a free quote</h2>
            <div className='grid sm:grid-cols-2 gap-4'>
              <input className={inputCls} placeholder='Your name *' value={form.name} onChange={update('name')} />
              <input className={inputCls} placeholder='Phone / WhatsApp *' value={form.phone} onChange={update('phone')} />
            </div>
            <div className='grid sm:grid-cols-2 gap-4'>
              <input className={inputCls} placeholder='Email' type='email' value={form.email} onChange={update('email')} />
              <input className={inputCls} placeholder='College / Company' value={form.organization} onChange={update('organization')} />
            </div>
            <div className='grid sm:grid-cols-2 gap-4'>
              <input className={inputCls} placeholder='Quantity (min 20) *' type='number' min='20' value={form.quantity} onChange={update('quantity')} />
              <select className={inputCls} value={form.productType} onChange={update('productType')}>
                <option>Oversized T-shirt</option>
                <option>Acid Wash Tee</option>
                <option>Solid T-shirt</option>
                <option>Custom Printed Tee</option>
                <option>Not sure yet</option>
              </select>
            </div>
            <textarea className={inputCls} rows='3' placeholder='Tell us about your design, colours, sizes or deadline' value={form.message} onChange={update('message')} />
            <button type='submit' disabled={loading} className='ragged-solid-btn inline-flex items-center justify-center gap-2 px-6 py-3.5 text-white text-sm font-extrabold tracking-wide uppercase transition-all duration-300 hover:scale-[1.02] disabled:opacity-60 disabled:hover:scale-100'>
              {loading ? 'Sending…' : 'Request Quote'}
            </button>
          </form>

          {/* WhatsApp + info */}
          <div className='flex flex-col gap-5'>
            <div className='rounded-2xl p-6 sm:p-7' style={{ background: 'rgba(37,211,102,0.06)', border: '1px solid rgba(37,211,102,0.25)' }}>
              <h2 className='text-slate-100 text-lg font-bold mb-2'>Prefer WhatsApp?</h2>
              <p className='text-sm text-slate-400 mb-4'>Chat with our team directly for the fastest quote. Share your quantity, design and deadline.</p>
              <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappText}`} target='_blank' rel='noopener noreferrer'
                className='inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white text-sm font-bold transition-transform hover:scale-[1.02]' style={{ background: '#25D366' }}>
                <svg className='w-5 h-5' fill='currentColor' viewBox='0 0 24 24'><path d='M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.945C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 001.599 5.317l-.999 3.648 3.9-1.004zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.074-.148-.669-1.611-.916-2.206-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg>
                Chat on WhatsApp
              </a>
            </div>
            <div className='rounded-2xl p-6' style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(249,115,22,0.12)' }}>
              <h3 className='text-slate-200 font-semibold text-sm mb-3'>Why bulk with Ink Dapper</h3>
              <ul className='flex flex-col gap-2 text-sm text-slate-400'>
                <li className='flex gap-2'><span className='text-orange-400'>→</span> Better per-piece pricing as quantity grows</li>
                <li className='flex gap-2'><span className='text-orange-400'>→</span> Your logo, artwork or AI-generated design</li>
                <li className='flex gap-2'><span className='text-orange-400'>→</span> All sizes S–XXL, multiple colours</li>
                <li className='flex gap-2'><span className='text-orange-400'>→</span> Pan-India delivery from Vellore, Tamil Nadu</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkOrder;
