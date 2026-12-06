import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, PlusCircle, Receipt, Wallet } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

export function WalletPage() {
  const { user, updateLocalWallet } = useAuth();
  const [balance, setBalance] = useState(user?.walletBalance ?? 0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [topUpAmount, setTopUpAmount] = useState('5000');
  const [toppingUp, setToppingUp] = useState(false);
  const [message, setMessage] = useState('');

  const fetchWallet = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/wallet');
      setBalance(data.walletBalance);
      updateLocalWallet(data.walletBalance);
      setTransactions(data.transactions || []);
    } finally {
      setLoading(false);
    }
  }, [updateLocalWallet]);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const handleTopUp = async (e) => {
    e.preventDefault();
    setToppingUp(true);
    setMessage('');
    try {
      const { data } = await api.post('/wallet/topup', { amount: Number(topUpAmount) });
      setBalance(data.walletBalance);
      updateLocalWallet(data.walletBalance);
      setMessage(data.message);
    } catch (err) {
      setMessage(extractErrorMessage(err, 'Top-up failed.'));
    } finally {
      setToppingUp(false);
    }
  };

  return (
    <DashboardLayout
      title="Sahulat Wallet"
      subtitle="Simulated PKR balance, idempotent payment ledger, and booking receipts."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Available Balance</span>
              <Wallet className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-3 text-3xl font-bold font-mono-tabular text-slate-900">
              {formatPKR(balance)}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Protected by Idempotency-Key deduplication on every checkout.
            </p>
          </div>
        </div>

        {user?.role === 'Customer' && (
          <form
            onSubmit={handleTopUp}
            className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Simulated Wallet Top-Up
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add simulated PKR funds (500 – 50,000 PKR) for wallet bookings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="number"
                min={500}
                max={50000}
                step={500}
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                className="w-44 px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
              <button
                type="submit"
                disabled={toppingUp}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{toppingUp ? 'Adding...' : 'Add Funds'}</span>
              </button>
              {message && <span className="text-xs text-emerald-700 font-medium">{message}</span>}
            </div>
          </form>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Transaction Ledger</h2>
          <span className="text-xs font-mono-tabular text-slate-500">
            {transactions.length} record(s)
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading ledger...</div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No wallet transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Idempotency Key</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {transactions.map((tx) => {
                  const bookingObj =
                    typeof tx.booking === 'object' && tx.booking ? tx.booking : null;
                  const bookingId = bookingObj?._id || String(tx.booking);
                  const isCredit = tx.type === 'Credit';

                  return (
                    <tr key={tx._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono-tabular font-medium text-slate-900 whitespace-nowrap">
                        {tx.receiptNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div className="flex items-center gap-1.5">
                          {isCredit ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          )}
                          <span>{tx.description}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-500 max-w-[180px] truncate">
                        {tx.idempotencyKey}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-500 whitespace-nowrap">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                          isCredit ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatPKR(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`/receipt/${bookingId}`}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-medium"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Receipt</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
