'use client';

import { useEffect, useMemo, useState } from 'react';

const DEFAULT_SETTINGS = {
  theme: 'dark',
  restaurantLabel: 'Ресторан',
  planRevenue: 500000,
  avgCheckTarget: 2200,
  foodcostEnabled: false,
  foodcostTarget: 30,
  discountLimit: 9000,
  autoRefresh: true,
  compactMode: false,
  visibleMetrics: {
    revenue: true,
    checks: true,
    avgCheck: true,
    guests: true,
    discounts: true,
    foodcost: false
  }
};

const NAV_ITEMS = [
  { id: 'home', label: 'Главная', icon: '⌂' },
  { id: 'reports', label: 'Отчёты', icon: '▥' },
  { id: 'ai', label: 'Lumora', icon: '✦' },
  { id: 'tasks', label: 'Задачи', icon: '✓' },
  { id: 'menu', label: 'Меню', icon: '◌' },
  { id: 'settings', label: 'Ещё', icon: '•••' }
];

const QUICK_QUESTIONS = [
  'Где мы теряем деньги?',
  'Что сделать до вечера?',
  'Почему упал средний чек?',
  'Какие блюда продвигать?',
  'Сделай отчёт для управляющего'
];

function money(value) {
  const n = Number(value || 0);
  return `${Math.round(n).toLocaleString('ru-RU')} ₽`;
}

function numberText(value) {
  return Math.round(Number(value || 0)).toLocaleString('ru-RU');
}

function percentText(value) {
  const n = Number(value || 0);
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function shortDate(date) {
  if (!date) return 'Сегодня';
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function loadSettings() {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const stored = JSON.parse(localStorage.getItem('lumora_settings') || 'null');
    return {
      ...DEFAULT_SETTINGS,
      ...(stored || {}),
      visibleMetrics: { ...DEFAULT_SETTINGS.visibleMetrics, ...(stored?.visibleMetrics || {}) }
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function Sparkline({ data = [], mode = 'revenue' }) {
  const values = data.map((item) => Number(item?.[mode] || item?.revenue || 0)).filter(Number.isFinite);
  const safe = values.length ? values : [0, 1, 0.6, 1.3, 1.1, 1.8, 2.1];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = max - min || 1;
  const points = safe.map((value, index) => {
    const x = (index / Math.max(safe.length - 1, 1)) * 100;
    const y = 42 - ((value - min) / range) * 32;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg className="spark" viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="sparkFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <polygon points={`0,46 ${points} 100,46`} fill="url(#sparkFill)" />
    </svg>
  );
}

function MetricCard({ metric, week }) {
  const statusClass = metric?.status || 'neutral';
  return (
    <article className={`metric-card ${statusClass}`}>
      <div className="metric-head">
        <span>{metric?.label}</span>
        <b>{metric?.delta || '—'}</b>
      </div>
      <div className="metric-value">{metric?.value || '—'}</div>
      <Sparkline data={week} mode={metric?.key === 'avgCheck' ? 'avgCheck' : metric?.key === 'checks' ? 'checks' : 'revenue'} />
    </article>
  );
}

function SectionTitle({ title, action }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {action ? <span>{action}</span> : null}
    </div>
  );
}

function StatusPill({ children, tone = 'neutral' }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

function BottomNav({ active, onChange }) {
  return (
    <nav className="bottom-nav">
      {NAV_ITEMS.map((item) => (
        <button key={item.id} className={active === item.id ? 'active' : ''} onClick={() => onChange(item.id)}>
          <span>{item.icon}</span>
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function Header({ summary, restaurantId, setRestaurantId, restaurants, onNotifications, settings, onThemeToggle }) {
  return (
    <header className="topbar">
      <div>
        <div className="muted small">{summary?.period?.title || `День в базе: ${summary?.period?.date || '—'}`}</div>
        <div className="restaurant-line">
          <select value={restaurantId} onChange={(event) => setRestaurantId(event.target.value)} aria-label="Ресторан">
            <option value="all">Вся сеть</option>
            {restaurants.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <span>{shortDate(summary?.period?.date)}</span>
        </div>
      </div>
      <div className="top-actions">
        <button className="icon-btn" onClick={onThemeToggle} aria-label="Сменить тему">{settings.theme === 'dark' ? '☾' : '☀'}</button>
        <button className="icon-btn attention" onClick={onNotifications} aria-label="Уведомления">⌁</button>
      </div>
    </header>
  );
}

function HomeScreen({ summary, settings, setTab }) {
  const metrics = (summary?.metrics || []).filter((metric) => settings.visibleMetrics?.[metric.key] !== false);
  const mainMetrics = settings.compactMode ? metrics.slice(0, 4) : metrics.slice(0, 6);
  const plan = summary?.plan?.dailyRevenue || settings.planRevenue;
  const revenueRaw = summary?.metrics?.find((item) => item.key === 'revenue')?.raw || summary?.restaurant?.revenue || 0;
  const planPercent = plan ? Math.min(Math.round((revenueRaw / plan) * 100), 999) : 0;
  const urgent = summary?.problems?.find((item) => item.level === 'bad') || summary?.problems?.[0];
  const losses = summary?.moneyLosses || [];

  return (
    <div className="screen-stack">
      <section className="hero-card">
        <div>
          <span className="live-dot">Live</span>
          <h1>{money(revenueRaw)}</h1>
          <p>План выполнен на {planPercent}%. Данные обновляются автоматически через iiko и n8n.</p>
        </div>
        <div className="progress-ring" style={{ '--progress': `${Math.min(planPercent, 100)}%` }}>
          <b>{planPercent}%</b>
          <span>плана</span>
        </div>
      </section>

      <section className="metrics-grid">
        {mainMetrics.map((metric) => (
          <MetricCard key={metric.key} metric={metric} week={summary?.week} />
        ))}
      </section>

      {urgent ? (
        <section className="problem-card">
          <SectionTitle title="Главный сигнал" action="сегодня" />
          <h3>{urgent.title}</h3>
          <p>{urgent.reason || urgent.text || 'Есть отклонение, которое стоит проверить до конца дня.'}</p>
          <div className="row-between">
            <StatusPill tone={urgent.level === 'bad' ? 'bad' : 'warn'}>{urgent.impact || 'требует внимания'}</StatusPill>
            <button className="text-btn" onClick={() => setTab('tasks')}>Создать задачу</button>
          </div>
        </section>
      ) : null}

      <section className="action-card">
        <SectionTitle title="Действия на сегодня" />
        {(summary?.actionPlan || []).slice(0, 3).map((item, index) => (
          <div className="action-line" key={`${item.title}-${index}`}>
            <span>{index + 1}</span>
            <div>
              <b>{item.title}</b>
              <p>{item.text}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="loss-strip">
        {losses.slice(0, 3).map((item) => (
          <button key={item.title} onClick={() => setTab('reports')}>
            <span>{item.title}</span>
            <b>{money(item.amount)}</b>
          </button>
        ))}
      </section>
    </div>
  );
}

function ReportsScreen({ summary, settings }) {
  const metrics = summary?.metrics || [];
  const channels = summary?.salesChannels || summary?.channels || [];
  const week = summary?.week || [];
  const avgCheck = metrics.find((item) => item.key === 'avgCheck');
  const checks = metrics.find((item) => item.key === 'checks');
  const guests = metrics.find((item) => item.key === 'guests');
  const discounts = metrics.find((item) => item.key === 'discounts');

  return (
    <div className="screen-stack">
      <SectionTitle title="Отчёты" action={summary?.period?.date || 'сегодня'} />
      <section className="chart-card large">
        <div className="row-between">
          <div>
            <span className="muted small">Выручка за неделю</span>
            <h2>{money(summary?.network?.totals?.revenue || metrics.find((m) => m.key === 'revenue')?.raw)}</h2>
          </div>
          <StatusPill tone="good">авто</StatusPill>
        </div>
        <Sparkline data={week} />
        <div className="week-bars">
          {week.map((day) => (
            <div key={day.date || day.day}>
              <span style={{ height: `${Math.max(12, Math.min(96, (Number(day.revenue || 0) / Math.max(...week.map((d) => Number(d.revenue || 1)))) * 96))}%` }} />
              <small>{day.day}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="quick-grid">
        <MetricCard metric={avgCheck} week={week} />
        <MetricCard metric={checks} week={week} />
        <MetricCard metric={guests} week={week} />
        <MetricCard metric={discounts} week={week} />
      </section>

      <section className="list-card">
        <SectionTitle title="Каналы продаж" />
        {channels.length ? channels.map((channel) => (
          <div className="channel-row" key={channel.key || channel.name}>
            <div>
              <b>{channel.name}</b>
              <span>{channel.checks || 0} чеков · средний {money(channel.avgCheck)}</span>
            </div>
            <div className="channel-right">
              <b>{money(channel.revenue)}</b>
              <span>{channel.share || 0}%</span>
            </div>
          </div>
        )) : (
          <p className="muted">Каналы появятся, когда таблица channel_sales даст данные за выбранный день.</p>
        )}
      </section>

      {!settings.foodcostEnabled ? (
        <section className="notice-card">
          <b>Фудкост скрыт из клиентского режима</b>
          <p>Поле себестоимости в iiko ещё не подключено. Показывать 0% или выдуманную цифру не будем.</p>
        </section>
      ) : null}
    </div>
  );
}

function AiScreen({ summary, restaurantId }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Я Lumora. Спроси, где ресторан теряет деньги, что сделать сегодня или какие блюда продвигать.' }
  ]);
  const [loading, setLoading] = useState(false);

  async function ask(text) {
    const finalQuestion = String(text || question).trim();
    if (!finalQuestion || loading) return;
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: finalQuestion }]);
    setLoading(true);
    try {
      const response = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurant_id: restaurantId, question: finalQuestion, ai_mode: 'director' })
      });
      const data = await response.json();
      setMessages((prev) => [...prev, { role: 'assistant', text: data.answer || 'Lumora не смогла ответить. Проверь ключ OpenAI и данные.' }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', text: 'Не получилось обратиться к AI. Проверь интернет, Vercel и /api/ai-chat.' }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="screen-stack ai-screen">
      <SectionTitle title="Lumora AI" action="управленческий помощник" />
      <section className="ai-summary-card">
        <b>AI-сводка на сегодня</b>
        <p>{summary?.ai?.summary || 'Данные загружаются. Lumora ответит, когда появится сводка.'}</p>
      </section>

      <section className="quick-questions">
        {QUICK_QUESTIONS.map((item) => (
          <button key={item} onClick={() => ask(item)}>{item}</button>
        ))}
      </section>

      <section className="chat-window">
        {messages.map((message, index) => (
          <div className={`message ${message.role}`} key={`${message.role}-${index}`}>
            {message.text}
          </div>
        ))}
        {loading ? <div className="message assistant loading">Lumora думает…</div> : null}
      </section>

      <form className="chat-input" onSubmit={(event) => { event.preventDefault(); ask(); }}>
        <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Задайте вопрос…" />
        <button type="submit">➤</button>
      </form>
    </div>
  );
}

function TasksScreen({ summary }) {
  const generated = (summary?.moneyLosses || []).map((item, index) => ({
    id: `${item.title}-${index}`,
    title: item.title,
    priority: item.level === 'bad' ? 'Высокий' : item.level === 'warn' ? 'Средний' : 'Низкий',
    potential: item.amount,
    description: item.action || item.reason,
    status: index === 0 ? 'В работу' : 'Не начато'
  }));

  return (
    <div className="screen-stack">
      <SectionTitle title="Задачи" action="на сегодня" />
      <div className="priority-tabs">
        <span className="active">Все</span>
        <span>Высокий</span>
        <span>Средний</span>
        <span>Низкий</span>
      </div>
      <section className="task-list">
        {generated.map((task) => (
          <article className="task-card" key={task.id}>
            <div className="row-between">
              <h3>{task.title}</h3>
              <StatusPill tone={task.priority === 'Высокий' ? 'bad' : task.priority === 'Средний' ? 'warn' : 'neutral'}>{task.priority}</StatusPill>
            </div>
            <p>{task.description}</p>
            <div className="row-between">
              <span className="muted">Потенциал: {money(task.potential)}</span>
              <button className="mini-btn">{task.status}</button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

function MenuScreen({ summary }) {
  const dishes = summary?.topDishes || [];
  const low = summary?.lowDishes || [];
  return (
    <div className="screen-stack">
      <SectionTitle title="Популярные блюда" action="без фото" />
      <section className="list-card">
        {dishes.slice(0, 8).map((dish, index) => (
          <div className="dish-row" key={`${dish.name}-${index}`}>
            <div className="dish-rank">{index + 1}</div>
            <div>
              <b>{dish.name}</b>
              <span>{dish.category || 'Меню'} · {dish.amount || `${numberText(dish.rawAmount)} шт.`}</span>
            </div>
            <div className="dish-money">{dish.revenue || money(dish.rawRevenue)}</div>
          </div>
        ))}
      </section>
      <section className="list-card">
        <SectionTitle title="Что проверить" />
        {low.slice(0, 5).map((dish) => (
          <div className="check-row" key={dish.name}>
            <div>
              <b>{dish.name}</b>
              <span>{dish.issue || dish.ai}</span>
            </div>
            <StatusPill tone="warn">рост</StatusPill>
          </div>
        ))}
      </section>
    </div>
  );
}

function SettingsScreen({ settings, setSettings, summary, refresh }) {
  const [draft, setDraft] = useState(settings);
  const [saved, setSaved] = useState(false);

  useEffect(() => setDraft(settings), [settings]);

  function update(path, value) {
    setDraft((prev) => {
      if (path.startsWith('visibleMetrics.')) {
        const key = path.split('.')[1];
        return { ...prev, visibleMetrics: { ...prev.visibleMetrics, [key]: value } };
      }
      return { ...prev, [path]: value };
    });
  }

  function save() {
    setSettings(draft);
    localStorage.setItem('lumora_settings', JSON.stringify(draft));
    document.documentElement.dataset.theme = draft.theme;
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  }

  return (
    <div className="screen-stack settings-screen">
      <SectionTitle title="Настройки" action={saved ? 'сохранено' : 'редактирование'} />
      <section className="profile-card">
        <div className="avatar">L</div>
        <div>
          <b>Lumora</b>
          <span>AI-аналитик ресторана</span>
        </div>
      </section>

      <section className="form-card">
        <label>
          Название ресторана в интерфейсе
          <input value={draft.restaurantLabel} onChange={(event) => update('restaurantLabel', event.target.value)} />
        </label>
        <label>
          План выручки на день
          <input type="number" value={draft.planRevenue} onChange={(event) => update('planRevenue', Number(event.target.value))} />
        </label>
        <label>
          Цель среднего чека
          <input type="number" value={draft.avgCheckTarget} onChange={(event) => update('avgCheckTarget', Number(event.target.value))} />
        </label>
        <label>
          Лимит скидок
          <input type="number" value={draft.discountLimit} onChange={(event) => update('discountLimit', Number(event.target.value))} />
        </label>
      </section>

      <section className="form-card">
        <div className="settings-row">
          <div>
            <b>Тема</b>
            <span>Клиент может открыть в тёмном или светлом режиме</span>
          </div>
          <select value={draft.theme} onChange={(event) => update('theme', event.target.value)}>
            <option value="dark">Тёмная</option>
            <option value="light">Светлая</option>
          </select>
        </div>
        <div className="settings-row">
          <div>
            <b>Компактный режим</b>
            <span>Меньше блоков на главном экране</span>
          </div>
          <input type="checkbox" checked={draft.compactMode} onChange={(event) => update('compactMode', event.target.checked)} />
        </div>
        <div className="settings-row">
          <div>
            <b>Показывать фудкост</b>
            <span>Включать только после подключения себестоимости iiko</span>
          </div>
          <input type="checkbox" checked={draft.foodcostEnabled} onChange={(event) => update('foodcostEnabled', event.target.checked)} />
        </div>
      </section>

      <section className="form-card">
        <b>Карточки на главном экране</b>
        {Object.entries(DEFAULT_SETTINGS.visibleMetrics).map(([key]) => {
          const metric = summary?.metrics?.find((item) => item.key === key);
          return (
            <div className="settings-row" key={key}>
              <span>{metric?.label || key}</span>
              <input type="checkbox" checked={draft.visibleMetrics?.[key] !== false} onChange={(event) => update(`visibleMetrics.${key}`, event.target.checked)} />
            </div>
          );
        })}
      </section>

      <button className="primary-btn sticky-save" onClick={save}>Сохранить и обновить интерфейс</button>
      <button className="ghost-btn" onClick={refresh}>Обновить данные из API</button>
    </div>
  );
}

function NotificationsModal({ summary, close }) {
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="row-between">
          <h2>Уведомления</h2>
          <button className="icon-btn" onClick={close}>×</button>
        </div>
        {(summary?.alerts || []).slice(0, 5).map((alert) => (
          <div className={`alert-line ${alert.level}`} key={alert.title}>
            <b>{alert.title}</b>
            <p>{alert.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Page() {
  const [tab, setTab] = useState('home');
  const [restaurantId, setRestaurantId] = useState('all');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [showNotifications, setShowNotifications] = useState(false);

  const restaurants = summary?.network?.restaurants || [];

  async function loadSummary(selected = restaurantId) {
    try {
      setError('');
      const response = await fetch(`/api/summary?restaurant_id=${selected}&t=${Date.now()}`, { cache: 'no-store' });
      const data = await response.json();
      setSummary(data);
    } catch {
      setError('Не удалось загрузить /api/summary');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const next = loadSettings();
    setSettings(next);
    document.documentElement.dataset.theme = next.theme;
    window.Telegram?.WebApp?.ready?.();
    window.Telegram?.WebApp?.expand?.();
  }, []);

  useEffect(() => {
    loadSummary(restaurantId);
  }, [restaurantId]);

  useEffect(() => {
    if (!settings.autoRefresh) return undefined;
    const id = setInterval(() => loadSummary(restaurantId), 30000);
    return () => clearInterval(id);
  }, [restaurantId, settings.autoRefresh]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const screen = useMemo(() => {
    if (loading) return <div className="loading-screen"><span className="loader" />Загружаем реальные данные…</div>;
    if (error) return <div className="error-screen">{error}<button onClick={() => loadSummary()}>Повторить</button></div>;
    if (tab === 'reports') return <ReportsScreen summary={summary} settings={settings} />;
    if (tab === 'ai') return <AiScreen summary={summary} restaurantId={restaurantId} />;
    if (tab === 'tasks') return <TasksScreen summary={summary} />;
    if (tab === 'menu') return <MenuScreen summary={summary} />;
    if (tab === 'settings') return <SettingsScreen settings={settings} setSettings={setSettings} summary={summary} refresh={() => loadSummary()} />;
    return <HomeScreen summary={summary} settings={settings} setTab={setTab} />;
  }, [tab, summary, loading, error, settings, restaurantId]);

  return (
    <main className="app-shell">
      <div className="phone-frame">
        <Header
          summary={summary}
          restaurantId={restaurantId}
          setRestaurantId={setRestaurantId}
          restaurants={restaurants}
          onNotifications={() => setShowNotifications(true)}
          settings={settings}
          onThemeToggle={() => setSettings((prev) => {
            const next = { ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' };
            localStorage.setItem('lumora_settings', JSON.stringify(next));
            return next;
          })}
        />
        <div className="content-area">{screen}</div>
        <BottomNav active={tab} onChange={setTab} />
        {showNotifications ? <NotificationsModal summary={summary} close={() => setShowNotifications(false)} /> : null}
      </div>
    </main>
  );
}
