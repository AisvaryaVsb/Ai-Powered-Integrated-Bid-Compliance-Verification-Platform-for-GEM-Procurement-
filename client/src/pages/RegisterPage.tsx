import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Building2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface RegisterForm {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  companyName: string;
  gstNumber: string;
  panNumber: string;
  annualTurnoverCr: number;
  yearsOfExperience: number;
  address: string;
  city: string;
  state: string;
  pincode: string;
  msmeRegistered: boolean;
}

const INDIAN_STATES = [
  'Maharashtra', 'Karnataka', 'Delhi', 'Tamil Nadu', 'Gujarat', 'Uttar Pradesh',
  'Telangana', 'West Bengal', 'Rajasthan', 'Haryana', 'Kerala', 'Madhya Pradesh', 'Punjab', 'Odisha',
];

export function RegisterPage() {
  const { registerVendor } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    defaultValues: {
      state: 'Maharashtra',
      annualTurnoverCr: 28,
      yearsOfExperience: 6,
      msmeRegistered: true,
    },
  });

  const onSubmit = async (data: RegisterForm) => {
    setSubmitting(true);
    try {
      await registerVendor(data as unknown as Record<string, unknown>);
      showToast('success', 'Vendor Registered', 'Your GeM vendor account has been created and logged in.');
      navigate('/');
    } catch (err) {
      showToast('error', 'Registration failed', err instanceof Error ? err.message : 'Please check inputs');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F3] text-[#202124] flex items-center justify-center p-4 py-10">
      <div className="max-w-3xl w-full saas-card p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#D5EAE5] text-[#202124] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold">Vendor Onboarding & Registration</h1>
              <p className="text-xs text-[#777777]">Register your legal entity to participate in GeM tenders & AI compliance checks</p>
            </div>
          </div>
          <Link to="/login" className="px-4 py-1.5 rounded-full border border-[#E5E7EB] bg-[#F3F5F3] text-xs font-semibold text-[#202124] hover:bg-[#D5EAE5]">
            Back to Sign In
          </Link>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Authorized Contact Name *</label>
            <input {...register('fullName', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="Rohan Sharma" />
            {errors.fullName && <span className="text-[11px] text-[#D95367]">Required</span>}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Corporate Email *</label>
            <input type="email" {...register('email', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="bids@company.in" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password (min 6 chars) *</label>
            <input type="password" {...register('password', { required: true, minLength: 6 })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone Number</label>
            <input {...register('phone')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="+91-9820011223" />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Registered Company / Legal Name *</label>
            <input {...register('companyName', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="Deccan Infra Systems Pvt. Ltd." />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">GSTIN (15-char) *</label>
            <input {...register('gstNumber', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm uppercase outline-none focus:bg-white" placeholder="27AAACD1234E1Z5" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">PAN Number (10-char) *</label>
            <input {...register('panNumber', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm uppercase outline-none focus:bg-white" placeholder="AAACD1234E" />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Annual Turnover (INR Crores)</label>
            <input type="number" step="0.1" {...register('annualTurnoverCr')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Years of Experience</label>
            <input type="number" {...register('yearsOfExperience')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Registered Office Address *</label>
            <input {...register('address', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="Plot 42, IT Park" />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">City *</label>
            <input {...register('city', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="Pune" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">State *</label>
              <select {...register('state')} className="w-full px-3 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white">
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Pincode *</label>
              <input {...register('pincode', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm outline-none focus:bg-white" placeholder="411001" />
            </div>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 pt-1">
            <input type="checkbox" id="msme" {...register('msmeRegistered')} className="rounded" />
            <label htmlFor="msme" className="text-xs font-medium">Registered under MSME / Udyam Procurement Preference</label>
          </div>

          <div className="md:col-span-2 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-[#D5EAE5] hover:bg-[#c5e2db] text-[#202124] font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 border border-[#BBDAD2]"
            >
              {submitting ? 'Creating Vendor Profile...' : 'Complete Vendor Registration'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
