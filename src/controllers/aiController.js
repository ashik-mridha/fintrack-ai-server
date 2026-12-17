import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const KEYWORDS = {
  যাতায়াত: ['pathao', 'uber', 'rickshaw', 'bus', 'cng', 'রিকশা', 'বাস', 'মেট্রো', 'train'],
  খাবার: ['foodpanda', 'kfc', 'restaurant', 'lunch', 'dinner', 'নাস্তা', 'খাবার', 'চা', 'coffee'],
  বিল: ['electricity', 'gas', 'internet', 'wifi', 'বিদ্যুৎ', 'বিল', 'wasa'],
  বাজার: ['bazar', 'বাজার', 'grocery', 'shwapno', 'meena'],
  শপিং: ['daraz', 'shopping', 'shirt', 'শপিং', 'amazon'],
  স্বাস্থ্য: ['pharmacy', 'doctor', 'hospital', 'medicine', 'ওষুধ'],
  শিক্ষা: ['course', 'book', 'tuition', 'স্কুল', 'কলেজ'],
  বিনোদন: ['netflix', 'spotify', 'movie', 'game', 'cinema'],
  বেতন: ['salary', 'বেতন', 'payroll'],
  ফ্রিল্যান্সিং: ['upwork', 'fiverr', 'freelance', 'client'],
};

const CATEGORY_EN = {
  খাবার: 'Food',
  যাতায়াত: 'Transport',
  বিল: 'Bills',
  বাজার: 'Groceries',
  শপিং: 'Shopping',
  স্বাস্থ্য: 'Health',
  শিক্ষা: 'Education',
  বিনোদন: 'Entertainment',
  অন্যান্য: 'Other',
  বেতন: 'Salary',
  ফ্রিল্যান্সিং: 'Freelancing',
};

const money = (n) => `৳${Number(n || 0).toLocaleString('en-IN')}`;

export const getAiSummary = asyncHandler(async (req, res) => {
  const en = req.query.lang === 'en';
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const userId = new mongoose.Types.ObjectId(req.user._id);

  const [totals, byCategory, recent] = await Promise.all([
    Transaction.aggregate([
      { $match: { user: userId, date: { $gte: start } } },
      { $group: { _id: '$type', total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { user: userId, type: 'expense', date: { $gte: start } } },
      { $group: { _id: '$category', total: { $sum: '$amount' } } },
      { $sort: { total: -1 } },
    ]),
    Transaction.find({ user: userId }).sort({ date: -1 }).limit(8).lean(),
  ]);

  const income = totals.find((t) => t._id === 'income')?.total || 0;
  const expense = totals.find((t) => t._id === 'expense')?.total || 0;
  const top = byCategory[0];
  const tips = [];

  if (!recent.length) {
    return res.json({
      summary: en
        ? 'No transactions yet. Add your first income or expense to see saving tips here.'
        : 'এখনো কোনো লেনদেন নেই। প্রথম আয় বা খরচ যোগ করলে এখানে সঞ্চয়ের পরামর্শ দেখাবে।',
      tips: en
        ? ['Start by adding today’s expense from the Add Entry page.']
        : ['নতুন এন্ট্রি পেজ থেকে আজকের খরচ যোগ করে শুরু করুন।'],
      stats: { income, expense },
    });
  }

  if (expense > income && income > 0) {
    tips.push(
      en
        ? 'Expenses have passed income this month — try cutting unnecessary shopping.'
        : 'এই মাসে খরচ আয় ছাড়িয়ে গেছে — অপ্রয়োজনীয় শপিং কমানোর চেষ্টা করুন।'
    );
  } else if (income > expense) {
    const save = income - expense;
    tips.push(
      en
        ? `You saved about ${money(save)} this month — keep it up.`
        : `এই মাসে প্রায় ৳${save.toLocaleString('en-IN')} সঞ্চয় হয়েছে — অভ্যাসটা ধরে রাখুন।`
    );
  }

  if (top) {
    const name = en ? CATEGORY_EN[top._id] || top._id : top._id;
    tips.push(
      en
        ? `Your biggest expense category is “${name}” (${money(top.total)}).`
        : `সবচেয়ে বেশি খরচ «${top._id}» ক্যাটাগরিতে (৳${top.total.toLocaleString('en-IN')})।`
    );
  }

  if (byCategory.find((c) => c._id === 'খাবার' && c.total > expense * 0.35)) {
    tips.push(
      en
        ? 'Food takes more than a third of your spending. Cooking at home more often will boost savings.'
        : 'খাবারে খরচ মোট খরচের এক-তৃতীয়াংশের বেশি। বাড়িতে রান্না বাড়ালে সঞ্চয় বাড়বে।'
    );
  }

  if (byCategory.find((c) => c._id === 'যাতায়াত' && c.total > expense * 0.25)) {
    tips.push(
      en
        ? 'Transport looks high — consider a weekly pass or shared rides.'
        : 'যাতায়াতে খরচ বেশি মনে হচ্ছে — সাপ্তাহিক পাস বা শেয়ারড রাইড বিবেচনা করুন।'
    );
  }

  if (tips.length < 2) {
    tips.push(
      en
        ? 'Adding a short note to every expense makes your month-end report much clearer.'
        : 'প্রতিটি খরচে ছোট নোট রাখলে মাস শেষে রিপোর্ট আরও স্পষ্ট হবে।'
    );
  }

  const summary =
    income || expense
      ? en
        ? `This month: income ${money(income)}, expenses ${money(expense)}, balance ${money(income - expense)}.`
        : `এই মাসে আয় ৳${income.toLocaleString('en-IN')} এবং খরচ ৳${expense.toLocaleString('en-IN')}। ব্যালেন্স ৳${(income - expense).toLocaleString('en-IN')}।`
      : en
        ? 'Not much data for this month yet. Add more transactions for sharper tips.'
        : 'এই মাসের ডাটা এখনো কম। আরও লেনদেন যোগ করলে পরামর্শ আরও নির্ভুল হবে।';

  res.json({ summary, tips, stats: { income, expense } });
});

export const categorize = asyncHandler(async (req, res) => {
  const text = String(req.body.text || '');
  const lower = text.toLowerCase();
  const category =
    Object.keys(KEYWORDS).find((cat) => KEYWORDS[cat].some((k) => lower.includes(k))) || 'অন্যান্য';
  const amount = Number(text.match(/\d+(\.\d+)?/)?.[0]) || null;
  const type = ['বেতন', 'ফ্রিল্যান্সিং', 'ব্যবসা', 'উপহার'].includes(category) ? 'income' : 'expense';
  // Category value stays canonical (Bangla) so filters and stored data keep working.
  res.json({ category, amount, type });
});
