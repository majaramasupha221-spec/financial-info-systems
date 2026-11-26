const STORAGE_KEY = 'pay-lesotho-fis-local-v1';
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const ROLES = ['executive', 'finance', 'operations', 'it', 'customer'];
const ASSET_ACCOUNTS = new Set([
  'cash',
  'accountsReceivable',
  'shortTermInvestments',
  'prepaidExpenses',
  'propertyEquipment',
  'intangibleAssets',
]);
const BALANCE_SHEET_ACCOUNTS = [
  'cash',
  'accountsReceivable',
  'shortTermInvestments',
  'prepaidExpenses',
  'propertyEquipment',
  'intangibleAssets',
  'accountsPayable',
  'shortTermDebt',
  'accruedExpenses',
  'longTermLoans',
  'shareCapital',
  'retainedEarnings',
];
const DEFAULT_BALANCE_SHEET = {
  cash: 1250000,
  accountsReceivable: 850000,
  shortTermInvestments: 400000,
  prepaidExpenses: 100000,
  propertyEquipment: 1800000,
  intangibleAssets: 600000,
  accountsPayable: 650000,
  shortTermDebt: 350000,
  accruedExpenses: 200000,
  longTermLoans: 1300000,
  shareCapital: 1500000,
  retainedEarnings: 1000000,
};
const DEFAULT_CHANNELS = [
  { partnerName: 'Vodacom M-Pesa', transactionCount: 85000, grossVolumeLSL: 6200000, feeRate: 0.02, successRate: 99.95, settlementSpeed: 'Instant (120ms)' },
  { partnerName: 'Econet EcoCash', transactionCount: 62000, grossVolumeLSL: 4500000, feeRate: 0.02, successRate: 99.92, settlementSpeed: 'Instant (140ms)' },
  { partnerName: 'Nedbank Lesotho', transactionCount: 22400, grossVolumeLSL: 2850230, feeRate: 0.018, successRate: 99.99, settlementSpeed: 'Real-time (80ms)' },
  { partnerName: 'X Payments (Multi)', transactionCount: 14850, grossVolumeLSL: 1300000, feeRate: 0.025, successRate: 99.88, settlementSpeed: 'Sub-second' },
];

function createId() {
  return crypto.randomUUID();
}

function createInitialState() {
  const year = new Date().getFullYear();
  return {
    version: 1,
    session: null,
    users: [],
    balanceSheets: {
      [year]: {
        ...DEFAULT_BALANCE_SHEET,
        year,
        updatedAt: new Date().toISOString(),
      },
    },
    transactions: [],
    channels: DEFAULT_CHANNELS.map(channel => ({ ...channel, _id: createId() })),
    payments: [],
  };
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pay-lesotho-local-change'));
    }
  } catch (error) {
    throw new Error(`Could not save local demo data in this browser: ${error.message}`);
  }
}

function loadState() {
  let serialized;
  try {
    serialized = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error(`Could not read local demo data in this browser: ${error.message}`);
  }
  if (serialized === null) {
    const state = createInitialState();
    saveState(state);
    return state;
  }

  let state;
  try {
    state = JSON.parse(serialized);
  } catch {
    throw new Error('Local demo data is unreadable. Clear this site’s browser storage to start a new demo.');
  }
  if (
    state?.version !== 1
    || !Array.isArray(state.users)
    || !Array.isArray(state.channels)
    || !Array.isArray(state.transactions)
    || !Array.isArray(state.payments)
    || !state.balanceSheets
  ) {
    throw new Error('Local demo data has an unsupported format. Clear this site’s browser storage to start a new demo.');
  }
  return state;
}

function httpError(status, message, details = {}) {
  const error = new Error(message);
  error.response = { status, data: { error: message, ...details } };
  return error;
}

function publicUser(user) {
  const { _id, id, name, email, role, active, createdAt } = user;
  return { _id: _id || id, id: id || _id, name, email, role, active, createdAt };
}

function currentUser(state) {
  if (!state.session) {
    throw httpError(401, 'Sign in to continue.', { setupRequired: state.users.length === 0 });
  }
  if (state.session.expiresAt <= Date.now()) {
    state.session = null;
    saveState(state);
    throw httpError(401, 'Your local session has expired. Sign in again.');
  }
  const user = state.users.find(item => item._id === state.session.userId);
  if (!user || !user.active) {
    state.session = null;
    saveState(state);
    throw httpError(401, 'This local account is inactive. Sign in with an active account.');
  }
  return user;
}

function requireRoles(state, allowedRoles) {
  const user = currentUser(state);
  if (allowedRoles.length && !allowedRoles.includes(user.role)) {
    throw httpError(403, 'You do not have permission to perform this action.');
  }
  return user;
}

function setSession(state, user) {
  state.session = {
    userId: user._id,
    expiresAt: Date.now() + SESSION_DURATION_MS,
  };
}

function validateIdentity(name, email) {
  const normalizedName = String(name || '').trim();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedName || normalizedName.length > 100 || normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw httpError(400, 'Enter a name and a valid email address.');
  }
  return { name: normalizedName, email: normalizedEmail };
}

function validatePassword(password) {
  if (!String(password || '')) throw httpError(400, 'Enter a password.');
}

function bytesToHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function derivePassword(password, salt) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('This browser does not support secure local password hashing. Use an up-to-date browser over HTTPS.');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

async function hashPassword(password) {
  validatePassword(password);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    passwordSalt: bytesToHex(salt),
    passwordHash: await derivePassword(password, salt),
  };
}

function hexToBytes(value) {
  if (!/^(?:[a-f\d]{2})+$/i.test(value)) return null;
  return new Uint8Array(value.match(/.{2}/g).map(byte => parseInt(byte, 16)));
}

async function verifyPassword(password, user) {
  const salt = hexToBytes(user.passwordSalt || '');
  if (!salt || !user.passwordHash) return false;
  return (await derivePassword(password, salt)) === user.passwordHash;
}

async function createUser(state, { name, email, password, role }) {
  const identity = validateIdentity(name, email);
  validatePassword(password);
  if (!ROLES.includes(role)) throw httpError(400, 'Select a valid account role.');
  if (state.users.some(user => user.email === identity.email)) {
    throw httpError(409, 'An account with that email already exists.');
  }
  const credentials = await hashPassword(password);
  const user = {
    _id: createId(),
    ...identity,
    ...credentials,
    role,
    active: true,
    createdAt: new Date().toISOString(),
  };
  state.users.push(user);
  return user;
}

function isValidYear(value) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= 2100;
}

function balanceSheetResult(balanceSheet) {
  const currentAssets = balanceSheet.cash
    + balanceSheet.accountsReceivable
    + balanceSheet.shortTermInvestments
    + balanceSheet.prepaidExpenses;
  const nonCurrentAssets = balanceSheet.propertyEquipment + balanceSheet.intangibleAssets;
  const totalAssets = currentAssets + nonCurrentAssets;
  const currentLiabilities = balanceSheet.accountsPayable
    + balanceSheet.shortTermDebt
    + balanceSheet.accruedExpenses;
  const nonCurrentLiabilities = balanceSheet.longTermLoans;
  const totalLiabilities = currentLiabilities + nonCurrentLiabilities;
  const totalEquity = balanceSheet.shareCapital + balanceSheet.retainedEarnings;
  return {
    balanceSheet,
    computed: {
      currentAssets,
      nonCurrentAssets,
      totalAssets,
      currentLiabilities,
      nonCurrentLiabilities,
      totalLiabilities,
      totalEquity,
      isBalanced: Math.abs(totalAssets - totalLiabilities - totalEquity) < 0.01,
      ratios: {
        currentRatio: currentLiabilities > 0 ? currentAssets / currentLiabilities : 0,
        quickRatio: currentLiabilities > 0
          ? (balanceSheet.cash + balanceSheet.accountsReceivable + balanceSheet.shortTermInvestments) / currentLiabilities
          : 0,
        workingCapital: currentAssets - currentLiabilities,
        debtToEquity: totalEquity > 0 ? (totalLiabilities / totalEquity) * 100 : 0,
        equityRatio: totalAssets > 0 ? (totalEquity / totalAssets) * 100 : 0,
      },
    },
  };
}

function cleanPath(path) {
  return String(path || '').replace(/^\/api\/?/, '').replace(/^\/+|\/+$/g, '');
}

async function handleGet(path, config = {}) {
  const state = loadState();
  const route = cleanPath(path);
  if (route === 'auth/me') {
    return { user: publicUser(currentUser(state)) };
  }
  if (route === 'balancesheet/years') {
    requireRoles(state, ['executive', 'finance', 'operations', 'it']);
    return Object.keys(state.balanceSheets).map(Number).sort((a, b) => b - a);
  }
  if (route === 'balancesheet') {
    requireRoles(state, ['executive', 'finance', 'operations', 'it']);
    const requestedYear = config.params?.year === undefined ? new Date().getFullYear() : Number(config.params.year);
    if (!isValidYear(requestedYear)) throw httpError(400, 'Choose a valid balance sheet year between 1900 and 2100.');
    const balanceSheet = state.balanceSheets[requestedYear];
    if (!balanceSheet) throw httpError(404, `No balance sheet exists for ${requestedYear}. Create it before viewing.`);
    return balanceSheetResult(balanceSheet);
  }
  if (route === 'balancesheet/transactions') {
    requireRoles(state, ['finance']);
    const year = Number(config.params?.year);
    if (!isValidYear(year)) throw httpError(400, 'Choose a valid transaction year between 1900 and 2100.');
    return state.transactions
      .filter(transaction => transaction.year === year)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  }
  if (route === 'channels') {
    requireRoles(state, ['executive', 'finance', 'operations', 'customer']);
    return state.channels;
  }
  if (route === 'customer-payments/recent') {
    const user = requireRoles(state, ['executive', 'finance', 'operations', 'customer']);
    return state.payments
      .filter(payment => user.role !== 'customer' || payment.customerUserId === user._id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20);
  }
  if (route === 'admin/users') {
    requireRoles(state, ['it']);
    return state.users
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(publicUser);
  }
  throw httpError(404, 'Local demo action was not found.');
}

async function handlePost(path, body = {}) {
  const route = cleanPath(path);
  if (route === 'auth/me') {
    const state = loadState();
    return { user: publicUser(currentUser(state)) };
  }
  if (route === 'auth/setup' || route === 'auth/signup') {
    const state = loadState();
    const isSetup = route === 'auth/setup';
    if (isSetup && state.users.length !== 0) throw httpError(409, 'A local administrator has already been created.');
    const user = await createUser(state, {
      name: body.name,
      email: body.email,
      password: body.password,
      role: isSetup ? 'it' : 'customer',
    });
    setSession(state, user);
    saveState(state);
    return {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }
  if (route === 'auth/login') {
    const state = loadState();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || email.length > 254 || !password) throw httpError(400, 'Enter your email and password.');
    const user = state.users.find(item => item.email === email);
    if (!user || !user.active || !(await verifyPassword(password, user))) {
      throw httpError(401, 'Email or password is incorrect.');
    }
    setSession(state, user);
    saveState(state);
    return { user: { id: user._id, name: user.name, email: user.email, role: user.role } };
  }
  if (route === 'auth/logout') {
    const state = loadState();
    state.session = null;
    saveState(state);
    return { message: 'Signed out.' };
  }
  if (route === 'auth/change-password') {
    const state = loadState();
    const user = currentUser(state);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    validatePassword(newPassword);
    if (!(await verifyPassword(currentPassword, user))) {
      throw httpError(400, 'The current password is incorrect.');
    }
    const credentials = await hashPassword(newPassword);
    Object.assign(user, credentials);
    setSession(state, user);
    saveState(state);
    return { message: 'Password updated for this browser’s local demo account.' };
  }
  if (route === 'admin/users') {
    const state = loadState();
    requireRoles(state, ['it']);
    const user = await createUser(state, body);
    saveState(state);
    return {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        active: user.active,
      },
    };
  }
  if (route === 'balancesheet') {
    const state = loadState();
    requireRoles(state, ['finance']);
    const year = Number(body.year);
    if (!isValidYear(year)) throw httpError(400, 'Choose a valid balance sheet year between 1900 and 2100.');
    if (state.balanceSheets[year]) throw httpError(409, `A balance sheet for ${year} already exists.`);
    const balanceSheet = {
      ...Object.fromEntries(BALANCE_SHEET_ACCOUNTS.map(account => [account, 0])),
      year,
      updatedAt: new Date().toISOString(),
    };
    state.balanceSheets[year] = balanceSheet;
    saveState(state);
    return { message: `Balance sheet for ${year} created.`, balanceSheet };
  }
  if (route === 'balancesheet/transactions') {
    const state = loadState();
    const user = requireRoles(state, ['finance']);
    const year = Number(body.year);
    const description = String(body.description || '').trim();
    const { debitAccount, creditAccount } = body;
    const amount = Number(body.amount);
    const amountInCents = Math.round(amount * 100);
    if (!isValidYear(year)) throw httpError(400, 'Choose a valid transaction year between 1900 and 2100.');
    if (!description || description.length > 200) {
      throw httpError(400, 'Enter a transaction description of 1 to 200 characters.');
    }
    if (!BALANCE_SHEET_ACCOUNTS.includes(debitAccount) || !BALANCE_SHEET_ACCOUNTS.includes(creditAccount) || debitAccount === creditAccount) {
      throw httpError(400, 'Choose different valid debit and credit accounts.');
    }
    if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - amountInCents) > 1e-7 || !Number.isSafeInteger(amountInCents)) {
      throw httpError(400, 'Enter a positive transaction amount with no more than two decimal places.');
    }
    const balanceSheet = state.balanceSheets[year];
    if (!balanceSheet) throw httpError(404, `No balance sheet exists for ${year}. Create it before adding transactions.`);
    const amountLSL = amountInCents / 100;
    const debitChange = ASSET_ACCOUNTS.has(debitAccount) ? amountLSL : -amountLSL;
    const creditChange = ASSET_ACCOUNTS.has(creditAccount) ? -amountLSL : amountLSL;
    const negativeBalance = [
      { account: debitAccount, change: debitChange },
      { account: creditAccount, change: creditChange },
    ].find(({ account, change }) => balanceSheet[account] + change < 0);
    if (negativeBalance) {
      throw httpError(
        400,
        `This transaction would make ${negativeBalance.account} negative. Its current balance is M ${balanceSheet[negativeBalance.account].toFixed(2)}, but the transaction would reduce it by M ${(-negativeBalance.change).toFixed(2)}.`,
      );
    }
    balanceSheet[debitAccount] += debitChange;
    balanceSheet[creditAccount] += creditChange;
    balanceSheet.updatedAt = new Date().toISOString();
    const transaction = {
      _id: createId(),
      year,
      description,
      debitAccount,
      creditAccount,
      amount: amountLSL,
      createdBy: user._id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.transactions.push(transaction);
    saveState(state);
    return { message: 'Transaction added and balance sheet updated.', transaction };
  }
  if (route === 'customer-payments') {
    const state = loadState();
    const user = requireRoles(state, ['customer']);
    const amount = Number(body.amountLSL);
    const amountInCents = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - amountInCents) > 1e-7 || !Number.isSafeInteger(amountInCents)) {
      throw httpError(400, 'Enter a positive payment amount with no more than two decimal places.');
    }
    const channel = state.channels.find(item => item._id === body.partnerChannelId);
    if (!channel) throw httpError(400, 'Select a valid payment partner.');
    const normalizedAmount = amountInCents / 100;
    const feeAmountLSL = Math.round(normalizedAmount * channel.feeRate * 100) / 100;
    const netAmountLSL = Math.round((normalizedAmount - feeAmountLSL) * 100) / 100;
    const now = new Date().toISOString();
    const payment = {
      _id: createId(),
      reference: `PL-${createId()}`,
      partnerChannelId: channel._id,
      customerUserId: user._id,
      partnerName: channel.partnerName,
      amountLSL: normalizedAmount,
      feeAmountLSL,
      status: 'simulated',
      createdAt: now,
      updatedAt: now,
    };
    channel.transactionCount += 1;
    channel.grossVolumeLSL += normalizedAmount;
    state.payments.push(payment);
    const year = new Date().getFullYear();
    const balanceSheet = state.balanceSheets[year] || {
      ...DEFAULT_BALANCE_SHEET,
      year,
      updatedAt: now,
    };
    balanceSheet.cash += netAmountLSL;
    balanceSheet.retainedEarnings += netAmountLSL;
    balanceSheet.updatedAt = now;
    state.balanceSheets[year] = balanceSheet;
    saveState(state);
    return {
      message: `Simulated payment recorded. Net M ${netAmountLSL.toFixed(2)} posted to balance sheet (Cash & Retained Earnings updated).`,
      payment,
      balanceSheetImpact: {
        cashAddedLSL: netAmountLSL,
        retainedEarningsAddedLSL: netAmountLSL,
      },
    };
  }
  throw httpError(404, 'Local demo action was not found.');
}

async function handlePatch(path, body = {}) {
  const state = loadState();
  const user = requireRoles(state, ['it']);
  const match = cleanPath(path).match(/^admin\/users\/([^/]+)$/);
  if (!match) throw httpError(404, 'Local demo action was not found.');
  const target = state.users.find(account => account._id === match[1]);
  if (!target) throw httpError(404, 'The user account was not found.');
  if (target._id === user._id) throw httpError(400, 'Your own role cannot be changed here.');
  if (!ROLES.includes(body.role) || typeof body.active !== 'boolean') {
    throw httpError(400, 'Select a valid role and account status.');
  }
  if (target.role === 'it' && target.active && (body.role !== 'it' || !body.active)) {
    const activeItAdmins = state.users.filter(account => account.role === 'it' && account.active).length;
    if (activeItAdmins <= 1) throw httpError(400, 'At least one active IT administrator must remain.');
  }
  target.role = body.role;
  target.active = body.active;
  saveState(state);
  return { user: publicUser(target) };
}

async function handleResetPassword(path, body = {}) {
  const state = loadState();
  const user = requireRoles(state, ['it']);
  const match = cleanPath(path).match(/^admin\/users\/([^/]+)\/reset-password$/);
  if (!match) throw httpError(404, 'Local demo action was not found.');
  const target = state.users.find(account => account._id === match[1]);
  if (!target) throw httpError(404, 'The user account was not found.');
  if (target._id === user._id) throw httpError(400, 'Use Change your password to update your own credentials.');
  const credentials = await hashPassword(String(body.password || ''));
  Object.assign(target, credentials);
  saveState(state);
  return { message: 'Password reset. The user must sign in again using the new password.' };
}

export const localApi = {
  async get(path, config) {
    return { data: await handleGet(path, config) };
  },
  async post(path, body) {
    if (/^admin\/users\/[^/]+\/reset-password$/.test(cleanPath(path))) {
      return { data: await handleResetPassword(path, body) };
    }
    return { data: await handlePost(path, body) };
  },
  async put(path, body) {
    const route = cleanPath(path);
    if (route !== 'balancesheet') throw httpError(404, 'Local demo action was not found.');
    const state = loadState();
    requireRoles(state, ['finance']);
    const year = Number(body.year);
    if (!isValidYear(year)) throw httpError(400, 'Choose a valid balance sheet year between 1900 and 2100.');
    const balanceSheet = state.balanceSheets[year];
    if (!balanceSheet) throw httpError(404, `No balance sheet exists for ${year}. Create it before saving.`);
    const values = {};
    for (const account of BALANCE_SHEET_ACCOUNTS) {
      const amount = Number(body[account]);
      if (!Number.isFinite(amount) || amount < 0) {
        throw httpError(400, 'Enter a valid non-negative amount for every balance sheet account.');
      }
      values[account] = amount;
    }
    Object.assign(balanceSheet, values, { updatedAt: new Date().toISOString() });
    saveState(state);
    return { data: { message: `Balance sheet for ${year} saved in this browser.`, bs: balanceSheet } };
  },
  async patch(path, body) {
    return { data: await handlePatch(path, body) };
  },
};
