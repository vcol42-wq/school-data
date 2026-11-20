import React, { useState, useEffect, useMemo } from 'react';
import { AppConfig } from '../types';
import { bellAudio, BellTone } from '../utils/audio';
import { 
  computeActiveTimelineState, 
  buildSchoolTimeline, 
  formatTime12,
  TimelineSlot 
} from '../utils/timingHelper';
import { getSupabase } from '../utils/supabaseClient';
import { 
  BellRing, 
  Volume2, 
  Clock, 
  Play, 
  CheckCircle, 
  Music, 
  Save, 
  Settings2,
  VolumeX,
  Volume1,
  RotateCcw,
  Sparkles,
  Layers,
  AlertTriangle
} from 'lucide-react';

interface AlarmTimerViewProps {
  config: AppConfig;
  setConfig: React.Dispatch<React.SetStateAction<AppConfig>>;
}

export const AlarmTimerView: React.FC<AlarmTimerViewProps> = ({ config, setConfig }) => {
  const [now, setNow] = useState(new Date());
  const [selectedTone, setSelectedTone] = useState<BellTone>(config.bellTone || 'classic_brass');
  const [volume, setVolume] = useState<number>(config.bellVolume ?? 80);
  const [isRingingLive, setIsRingingLive] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(false);

  // Form State for Schedule Timings (Default values + Custom durations matching Settings)
  const [startHour, setStartHour] = useState(config.schoolStartHour || '08:00');
  const [lessonMinutes, setLessonMinutes] = useState(config.lessonDurationMinutes || 45);
  const [breakMinutes, setBreakMinutes] = useState(config.breakDurationMinutes || 10);
  const [enableBellSound, setEnableBellSound] = useState(config.enableBellSound !== false);

  // Individual Lesson Durations (Lessons 1 to 6)
  const [customLessons, setCustomLessons] = useState<number[]>(() => {
    if (config.customLessonDurations && config.customLessonDurations.length === 6) {
      return [...config.customLessonDurations];
    }
    const def = config.lessonDurationMinutes || 45;
    return [def, def, def, def, def, def];
  });

  // Individual Break Durations (Breaks 1 to 5)
  const [customBreaks, setCustomBreaks] = useState<number[]>(() => {
    if (config.customBreakDurations && config.customBreakDurations.length === 5) {
      return [...config.customBreakDurations];
    }
    const defB = config.breakDurationMinutes || 10;
    return [defB, defB, defB, defB, defB];
  });

  // Tick clock every second
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Compute Active Lesson & Timeline using the authoritative timing helper
  const timelineState = useMemo(() => {
    return computeActiveTimelineState(config, now);
  }, [config, now]);

  // Preview Timeline based on CURRENT FORM DRAFT (shows live effect of changing inputs!)
  const draftConfig: Partial<AppConfig> = useMemo(() => ({
    schoolStartHour: startHour,
    lessonDurationMinutes: lessonMinutes,
    breakDurationMinutes: breakMinutes,
    customLessonDurations: customLessons,
    customBreakDurations: customBreaks
  }), [startHour, lessonMinutes, breakMinutes, customLessons, customBreaks]);

  const previewSlots: TimelineSlot[] = useMemo(() => {
    return buildSchoolTimeline(draftConfig);
  }, [draftConfig]);

  const formatMinSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Available Tones
  const tonesList: { id: BellTone; name: string; desc: string; icon: string }[] = [
    { id: 'classic_brass', name: 'الجرس النحاسي التقليدي (Classic Brass)', desc: 'رنات نحاسية ثلاثية كلاسيكية مع صدى طبيعي عميق', icon: '🔔' },
    { id: 'electronic_melody', name: 'النغمة اللحنية (Westminster Chime)', desc: 'نغمة موسيقية لحنية هادئة متدرجة الأوتار', icon: '🎵' },
    { id: 'digital_pulse', name: 'النبضات الرقمية الحديثة (Digital Pulse)', desc: 'نغمات إلكترونية عصرية سريعة وتنبيهية واضحة', icon: '⚡' },
    { id: 'gentle_chime', name: 'الرنين الهادئ الناعم (Gentle Chime)', desc: 'أوتار هادئة ومريحة لبيئات التعلم الابتدائية', icon: '✨' },
    { id: 'siren_alert', name: 'نغمة الإنذار القوية (Emergency Alert)', desc: 'صوت إنذار تصاعدي للحالات الطارئة والانصراف الفوري', icon: '🚨' }
  ];

  // Test Tone
  const handleTestTone = (tone: BellTone) => {
    bellAudio.setVolume(volume / 100);
    bellAudio.playTone(tone);
  };

  // Ring Bell Now (Manual trigger)
  const handleManualRing = () => {
    setIsRingingLive(true);
    bellAudio.setVolume(volume / 100);
    bellAudio.playTone(selectedTone);
    setTimeout(() => setIsRingingLive(false), 3000);
  };

  // Reset to default uniform durations
  const handleResetToUniform = () => {
    const defL = Number(lessonMinutes) || 45;
    const defB = Number(breakMinutes) || 10;
    setCustomLessons([defL, defL, defL, defL, defL, defL]);
    setCustomBreaks([defB, defB, defB, defB, defB]);
  };

  // Save Settings & Sync
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: AppConfig = {
      ...config,
      schoolStartHour: startHour,
      lessonDurationMinutes: Number(lessonMinutes),
      breakDurationMinutes: Number(breakMinutes),
      customLessonDurations: customLessons,
      customBreakDurations: customBreaks,
      enableBellSound: enableBellSound,
      bellTone: selectedTone,
      bellVolume: volume
    };

    setConfig(updated);
    try {
      localStorage.setItem('diyala_school_config', JSON.stringify(updated));
    } catch (_: unknown) {}

    // Cloud Sync (Supabase) if connected
    if (updated.schoolId && updated.schoolId !== 'school_01') {
      try {
        const client = getSupabase(updated.schoolId);
        if (client) {
          client.from('schools').upsert({
            id: updated.schoolId,
            name: updated.schoolName,
            config: {
              directorate_name: updated.directorateName,
              manager_name: updated.managerName,
              section_name: updated.sectionName,
              school_stage: updated.schoolStage || 'intermediate',
              schoolStartHour: updated.schoolStartHour,
              lessonDurationMinutes: updated.lessonDurationMinutes,
              breakDurationMinutes: updated.breakDurationMinutes,
              customLessonDurations: updated.customLessonDurations,
              customBreakDurations: updated.customBreakDurations,
              enableBellSound: updated.enableBellSound,
              bellTone: updated.bellTone,
              bellVolume: updated.bellVolume
            }
          }, { onConflict: 'id' }).then(() => {});
        }
      } catch (_: unknown) {}
    }

    setSaveFeedback(true);
    setTimeout(() => setSaveFeedback(false), 3500);
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-5 space-y-5">
      
      {/* Title & Banner */}
      <div className="bg-white p-5 rounded-2xl border-2 border-slate-300 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-950 border border-amber-300 text-xs font-black mb-1.5 shadow-2xs">
            <BellRing className="w-4 h-4 text-amber-600 animate-bounce" />
            <span>لوحة التحكم في المنبه والجرس المدرسي الذكي</span>
          </div>
          <h2 className="text-xl md:text-2xl font-black text-slate-900">
            توقيتات الحصص والدوام المدرسي وضبط نغمات الجرس
          </h2>
          <p className="text-xs text-slate-600 font-bold mt-0.5">
            تخصيص مدة كل درس وكل فرصة استراحة ليتطابق رنين الجرس التلقائي مع جدول الحصص الفعلي بدقة 100%
          </p>
        </div>

        {/* Manual Instant Ring Button */}
        <button
          onClick={handleManualRing}
          disabled={isRingingLive}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all shadow-md cursor-pointer ${
            isRingingLive 
              ? 'bg-rose-600 text-white animate-pulse scale-105' 
              : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 hover:scale-105'
          }`}
        >
          <BellRing className={`w-5 h-5 ${isRingingLive ? 'animate-spin' : ''}`} />
          <span>{isRingingLive ? '🔔 جاري رن الجرس الآن...' : '🔔 رن الجرس فوراً (يدوياً)'}</span>
        </button>
      </div>

      {/* Grid: 1. Live Countdown Card | 2. Sound Settings & Ringtones */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Col 1: Live Status & Countdown Card */}
        <div className="lg:col-span-1 space-y-4">
          
          <div className={`p-5 rounded-2xl border-2 shadow-md transition-all text-center space-y-3 ${
            timelineState.isWarning 
              ? 'bg-gradient-to-b from-rose-900 via-rose-950 to-slate-950 text-white border-rose-500 animate-pulse' 
              : timelineState.status === 'in_break' 
              ? 'bg-gradient-to-b from-amber-900 via-slate-900 to-slate-950 text-white border-amber-500' 
              : 'bg-gradient-to-b from-blue-900 via-indigo-950 to-slate-950 text-white border-blue-500'
          }`}>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-black text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              <span>{timelineState.currentTitle}</span>
            </div>

            <div className="font-mono font-black text-4xl sm:text-5xl tracking-widest text-amber-300 drop-shadow-md">
              {formatMinSec(timelineState.remainingSeconds)}
            </div>

            <div className="text-[11px] text-slate-300 font-bold">
              {timelineState.status === 'in_lesson' 
                ? 'الوقت المتبقي لانتهاء الحصة ورنين جرس الفرصة'
                : timelineState.status === 'in_break'
                ? 'الوقت المتبقي لانتهاء الفرصة ورنين جرس الحصة القادمة'
                : 'الوقت المتبقي لبدء الفعالية التالية'}
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-white/20 h-2.5 rounded-full overflow-hidden">
              <div 
                className="bg-amber-400 h-full transition-all duration-1000 rounded-full shadow-sm"
                style={{ width: `${timelineState.percentElapsed}%` }}
              />
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-between text-[10px] text-slate-300 font-mono font-bold">
              <span>الساعة الآن: {now.toLocaleTimeString('ar-IQ')}</span>
              <span>بداية الدوام: {config.schoolStartHour || '08:00'}</span>
            </div>
          </div>

          {/* Volume Control Card */}
          <div className="bg-white p-4 rounded-2xl border border-slate-300 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between text-xs font-black text-slate-800">
              <span className="flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-indigo-600" />
                <span>مستوى صوت الجرس:</span>
              </span>
              <span className="font-mono text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200">{volume}%</span>
            </div>

            <input
              type="range"
              min="0"
              max="100"
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                bellAudio.setVolume(v / 100);
              }}
              className="w-full accent-indigo-600 cursor-pointer"
            />

            <div className="flex justify-between text-[10px] text-slate-400 font-bold">
              <span className="flex items-center gap-1"><VolumeX className="w-3 h-3" /> كتم</span>
              <span className="flex items-center gap-1"><Volume1 className="w-3 h-3" /> متوسط</span>
              <span className="flex items-center gap-1"><Volume2 className="w-3 h-3" /> أقصى صوت</span>
            </div>
          </div>

          {/* Active Status Badge */}
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs font-bold space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">الرنين التلقائي:</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                config.enableBellSound ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}>
                {config.enableBellSound ? 'مفعل ومضبوط 🔔' : 'معطل 🔕'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">النغمة الحالية:</span>
              <span className="text-indigo-800 font-mono text-[11px] truncate max-w-[140px]">
                {tonesList.find(t => t.id === (config.bellTone || 'classic_brass'))?.name.split('(')[0] || 'كلاسيكي'}
              </span>
            </div>
          </div>

        </div>

        {/* Col 2 & 3: Tones Selector & Timings Form */}
        <div className="lg:col-span-2 space-y-5">
          
          {/* Section: Select Tone */}
          <div className="bg-white p-5 rounded-2xl border border-slate-300 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-black text-slate-900">
                  اختيار نغمة الجرس المدرسي (Tones Library)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 font-bold">اضغط للاستماع والتحديد</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {tonesList.map((t) => {
                const isSelected = selectedTone === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      setSelectedTone(t.id);
                      handleTestTone(t.id);
                    }}
                    className={`p-3 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-1.5 shadow-2xs ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-400/20'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{t.icon}</span>
                        <div>
                          <h4 className="text-xs font-black text-slate-900">{t.name}</h4>
                          <p className="text-[10px] text-slate-600 font-bold leading-tight">{t.desc}</p>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-[9.5px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full shrink-0 shadow-2xs">
                          المحددة ✓
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTestTone(t.id);
                      }}
                      className="mt-1 w-full py-1 px-2.5 rounded-lg bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-400 text-slate-800 hover:text-indigo-900 font-bold text-[10.5px] flex items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                    >
                      <Play className="w-2.5 h-2.5 fill-indigo-600 text-indigo-600" />
                      <span>تجربة النغمة 🔊</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section: School Daily Timings Schedule Form - FULLY UNIFIED WITH SETTINGS */}
          <form onSubmit={handleSaveSettings} className="bg-white p-5 rounded-2xl border-2 border-slate-300 shadow-xs space-y-4">
            
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    ضبط أوقات الحصص والدوام المدرسي (تخصيص كل درس وفرصة)
                  </h3>
                  <p className="text-[10.5px] text-slate-500 font-bold">
                    إعدادات موحدة ومتطابقة 100% مع شاشة الضبط والجدول العام
                  </p>
                </div>
              </div>

              {saveFeedback && (
                <span className="text-xs bg-emerald-100 text-emerald-900 border border-emerald-300 font-black px-3 py-1 rounded-xl animate-fade-in flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                  تم الحفظ ومطابقة التوقيتات بنجاح!
                </span>
              )}
            </div>

            {/* 1. General Default Timings */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-bold">
              <div>
                <label className="block text-slate-700 font-black mb-1">وقت بداية الدوام الرسمي:</label>
                <input
                  type="time"
                  value={startHour}
                  onChange={(e) => setStartHour(e.target.value)}
                  className="w-full p-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono font-black text-xs focus:border-indigo-600 focus:outline-none shadow-2xs"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 font-black mb-1">المدة الافتراضية للدرس (بالدقائق):</label>
                <input
                  type="number"
                  min="20"
                  max="90"
                  value={lessonMinutes}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setLessonMinutes(v);
                  }}
                  className="w-full p-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono font-black text-xs focus:border-indigo-600 focus:outline-none shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-black mb-1">المدة الافتراضية للفرصة (بالدقائق):</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={breakMinutes}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBreakMinutes(v);
                  }}
                  className="w-full p-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono font-black text-xs focus:border-indigo-600 focus:outline-none shadow-2xs"
                />
              </div>
            </div>

            {/* 2. Individual Lesson Durations (Lessons 1 to 6) */}
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-blue-900">
                  ⏱️ تخصيص مدة كل درس على حدة (بالدقائق):
                </label>
                <button
                  type="button"
                  onClick={handleResetToUniform}
                  className="text-[10px] text-indigo-700 hover:text-indigo-900 font-bold flex items-center gap-1 cursor-pointer"
                  title="إعادة ضبط كل الدروس على المدة الافتراضية"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>توحيد المدد</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {[1, 2, 3, 4, 5, 6].map((lNum) => {
                  const idx = lNum - 1;
                  const dur = customLessons[idx] ?? lessonMinutes ?? 45;
                  return (
                    <div key={lNum} className="bg-blue-50/60 p-2 rounded-xl border border-blue-200">
                      <span className="block text-[10.5px] font-black text-blue-800 mb-1">
                        الدرس {lNum}:
                      </span>
                      <input
                        type="number"
                        min={15}
                        max={90}
                        value={dur}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 45;
                          const next = [...customLessons];
                          next[idx] = val;
                          setCustomLessons(next);
                        }}
                        className="w-full p-1 rounded-lg border border-blue-300 bg-white font-black text-center text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Individual Break Durations (Breaks 1 to 5) with Merge (0 min) */}
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-amber-900">
                  ☕ تخصيص مدة كل فرصة استراحة (وضع 0 دقيقة = دمج الحصتين دون فاصل):
                </label>
                <span className="text-[10px] text-amber-700 font-bold">0د = دمج بدون رنين</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((bNum) => {
                  const bIdx = bNum - 1;
                  const bDur = customBreaks[bIdx] ?? breakMinutes ?? 10;
                  const isMerged = bDur === 0;

                  return (
                    <div 
                      key={bNum} 
                      className={`p-2 rounded-xl border transition-all ${
                        isMerged 
                          ? 'bg-amber-100/90 border-amber-400' 
                          : 'bg-amber-50/60 border-amber-200'
                      }`}
                    >
                      <span className="block text-[10.5px] font-black text-amber-900 mb-1">
                        فرصة {bNum} (بين {bNum} و {bNum + 1}):
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={bDur}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            const next = [...customBreaks];
                            next[bIdx] = val;
                            setCustomBreaks(next);
                          }}
                          className={`w-full p-1 rounded-lg border font-black text-center text-xs font-mono focus:outline-none ${
                            isMerged ? 'bg-amber-200 border-amber-500 text-amber-950' : 'bg-white border-amber-300'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...customBreaks];
                            next[bIdx] = isMerged ? (breakMinutes || 10) : 0;
                            setCustomBreaks(next);
                          }}
                          className={`text-[9px] font-black px-1.5 py-1 rounded transition-colors whitespace-nowrap cursor-pointer ${
                            isMerged 
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white' 
                              : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                          }`}
                          title={isMerged ? 'إلغاء الدمج واستعادة الفرصة' : 'دمج الحصتين بدون فرصة'}
                        >
                          {isMerged ? 'فصل' : 'دمج'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Live Visual Schedule Preview (مخطط الرنين التلقائي المتولد) */}
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>مخطط الرنين وجدول الحصص الفعلي المتولد:</span>
                </span>
                <span className="text-[10px] text-slate-500 font-bold">
                  بداية الدوام: {startHour} | نهاية الدوام: {previewSlots.length > 0 ? previewSlots[previewSlots.length - 1].endTimeFormatted : '—'}
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 text-[11px]">
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="bg-slate-200/80 text-slate-800 font-black text-[10.5px] border-b border-slate-300">
                      <th className="py-1 px-1.5 border-r border-slate-300">الفعالية</th>
                      <th className="py-1 px-1.5 border-r border-slate-300">المدة</th>
                      <th className="py-1 px-1.5 border-r border-slate-300">وقت البداية</th>
                      <th className="py-1 px-1.5 border-r border-slate-300">وقت النهاية</th>
                      <th className="py-1 px-1.5 text-indigo-900">موعد رنين الجرس 🔔</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium">
                    {previewSlots.map((slot, sIdx) => {
                      const isCurrent = timelineState.activeSlot?.name === slot.name;
                      return (
                        <tr 
                          key={sIdx}
                          className={`${
                            isCurrent 
                              ? 'bg-amber-100 font-black text-amber-950 ring-1 ring-amber-400' 
                              : slot.type === 'lesson'
                              ? 'bg-white'
                              : 'bg-amber-50/50 text-slate-700'
                          }`}
                        >
                          <td className="py-1 px-1.5 border-r border-slate-200 font-black">
                            {slot.name}
                            {isCurrent && <span className="mr-1 text-[9px] bg-rose-600 text-white px-1.5 py-0.2 rounded-full animate-pulse">الآن</span>}
                          </td>
                          <td className="py-1 px-1.5 border-r border-slate-200 font-mono">
                            {slot.durationMinutes} دقيقة
                          </td>
                          <td className="py-1 px-1.5 border-r border-slate-200 font-mono font-bold text-blue-700">
                            {slot.startTimeFormatted}
                          </td>
                          <td className="py-1 px-1.5 border-r border-slate-200 font-mono font-bold text-indigo-700">
                            {slot.endTimeFormatted}
                          </td>
                          <td className="py-1 px-1.5 font-mono text-[10px] text-slate-600">
                            يرن عند {slot.startTimeFormatted} وعند {slot.endTimeFormatted}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Checkbox Options & Submit */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-black text-slate-800">
                <input
                  type="checkbox"
                  checked={enableBellSound}
                  onChange={(e) => setEnableBellSound(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>تفعيل الرنين التلقائي للجرس عند بداية ونهاية كل حصة وفرصة</span>
              </label>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ التوقيتات وتوحيد الجرس الذكي ✓</span>
              </button>
            </div>
          </form>

        </div>

      </div>

    </div>
  );
};
