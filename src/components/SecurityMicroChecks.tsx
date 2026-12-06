"use client";

import React, { useState } from "react";

interface CheckItem {
  id: string;
  title: string;
  tip: string;
}

const MICRO_CHECKS: CheckItem[] = [
  {
    id: "pi-browser-origin",
    title: "التحقق من فتح التطبيق داخل Pi Browser ونطاق HTTPS الموثوق",
    tip: "تجنب فتح روابط المحفظة أو التطبيقات من رسائل مجهولة أو تحويلات خارجية غير متوقعة.",
  },
  {
    id: "passphrase-isolation",
    title: "التأكد من عدم طلب أو إدخال Passphrase المحفظة في أي موقع أو أداة",
    tip: "عبارة الاستعادة سرية تمامًا ولا تُكتب في أي نموذج ويب أو صفحة فحص أو بلاغ.",
  },
  {
    id: "memo-dust-review",
    title: "فحص نص Memo ومراجعة المعاملات ذات المبالغ الضئيلة جدًا (Dust)",
    tip: "قد تحتوي بعض المعاملات الصغيرة أو نصوص الـ Memo على روابط أو عبارات خادعة.",
  },
  {
    id: "recipient-address-match",
    title: "مطابقة أول وآخر أحرف عنوان المحفظة (G...) قبل تأكيد الإرسال",
    tip: "احرص دائمًا على التحقق من هوية الطرف المستلم قبل إتمام أي عملية تحويل.",
  },
];

export function SecurityMicroChecks() {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  function toggleCheck(id: string) {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const completedCount = Object.values(checkedIds).filter(Boolean).length;

  return (
    <section
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "18px",
        backgroundColor: "#ffffff",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
        <h2 style={{ margin: 0, fontSize: "18px" }}>4. الفحوصات الأمنية التفاعلية السريعة</h2>
        <span style={{ fontSize: "13px", fontWeight: 600, color: "#374151" }}>
          المكتمل: {completedCount} / {MICRO_CHECKS.length}
        </span>
      </div>

      <p style={{ color: "#4b5563", fontSize: "14px", marginTop: "6px" }}>
        قائمة تحقق سريعة قبل التفاعل مع رابط أو إتمام معاملة مالية.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
        {MICRO_CHECKS.map((item) => {
          const isChecked = Boolean(checkedIds[item.id]);
          return (
            <label
              key={item.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                padding: "12px",
                borderRadius: "10px",
                backgroundColor: isChecked ? "#f0fdf4" : "#f9fafb",
                border: `1px solid ${isChecked ? "#86efac" : "#e5e7eb"}`,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleCheck(item.id)}
                style={{ marginTop: "3px" }}
              />
              <div>
                <div style={{ fontWeight: 600, fontSize: "14px", color: "#111827" }}>{item.title}</div>
                <div style={{ fontSize: "13px", color: "#4b5563", marginTop: "3px" }}>{item.tip}</div>
              </div>
            </label>
          );
        })}
      </div>
    </section>
  );
}
