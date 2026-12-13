javascript:(function() {
    'use strict';
    const VIEWER_URL = "https://mutlaq1.com/qu-schedule/";
    const TEMP_STORAGE_KEY = 'temp_qu_schedule_data';

    function parseTimeDetails(detailsRaw) {
        if (!detailsRaw || detailsRaw.trim() === '') return { timeText: 'غير محدد', location: 'غير محدد' };
        let loc = 'غير محدد';
        if (detailsRaw.includes('@r')) {
            const locMatch = detailsRaw.match(/@r(.*?)(?:@n|@t|$)/);
            if (locMatch && locMatch[1] && locMatch[1].trim() !== '') loc = locMatch[1].trim();
        }
        if (detailsRaw.includes('@t')) {
            const dayMap = { '1': 'الأحد', '2': 'الاثنين', '3': 'الثلاثاء', '4': 'الأربعاء', '5': 'الخميس', '6': 'الجمعة', '7': 'السبت' };
            const timeParts = detailsRaw.split(/@n\s*/).map(part => {
                const segments = part.split('@t');
                if (segments.length < 2) return null;
                const days = segments[0].trim().split(/\s+/).map(d => dayMap[d] || d).join(' ');
                const timeStr = segments[1].replace(/@r.*$/, '').trim();
                return `${days}: ${timeStr}`;
            }).filter(Boolean);
            const timeText = timeParts.length > 0 ? timeParts.join('<br>') : 'غير محدد';
            return { timeText, location: loc };
        }
        return { timeText: 'غير محدد', location: loc };
    }

    const hiddenVal = (row, suffix) => {
        const el = row.querySelector(`input[type="hidden"][id$=":${suffix}"]`);
        return el && el.value ? el.value.trim() : '';
    };

    const txt = (row, sel) => {
        const el = row.querySelector(sel);
        return el ? el.textContent.trim() : '';
    };

    function readOldRow(row) {
        const getVal = (th) => {
            const cell = row.querySelector(`td[data-th=" ${th} "]`) || row.querySelector(`td[data-th="${th}"]`) || row.querySelector(`td[data-th*="${th}"]`);
            return cell ? cell.textContent.trim() : '';
        };
        return {
            code: getVal('رمز المقرر'),
            name: getVal('اسم المقرر'),
            section: getVal('الشعبة'),
            hours: getVal('الساعات'),
            type: getVal('النشاط'),
            status: getVal('الحالة'),
            campus: getVal('المقر'),
            instructor: hiddenVal(row, 'instructor'),
            detailsRaw: hiddenVal(row, 'section'),
            examPeriodId: hiddenVal(row, 'examPeriod')
        };
    }

    let cachedCampus = null;
    function pageCampus() {
        if (cachedCampus !== null) return cachedCampus;
        cachedCampus = '';
        const icons = document.querySelectorAll('main .hgi-location-01, .hgi-location-01');
        for (const ic of icons) {
            const box = ic.parentElement;
            if (!box || box.closest('.ocSRow')) continue;
            const b = box.querySelector('b');
            if (b && b.textContent.trim()) { cachedCampus = b.textContent.trim(); break; }
        }
        return cachedCampus;
    }

    function readNewRow(row) {
        const d = row.dataset || {};
        const article = row.closest('article.tcCrs');
        let status = txt(row, '.c-st .ps span') || txt(row, '.c-st');
        if (!status) {
            const ps = row.querySelector('.c-st .ps');
            if (ps) status = ps.classList.contains('closed') ? 'مغلقة' : (ps.classList.contains('open') ? 'مفتوحة' : '');
        }
        let campus = txt(row, '.ocSrc .ocCamp');
        if (!campus && article) {
            const loc = article.querySelector('.tcMeta .hgi-location-01');
            if (loc && loc.parentElement) campus = loc.parentElement.textContent.trim();
        }
        if (!campus) campus = pageCampus();
        const timesEl = row.querySelector('input.ocTimesV');
        return {
            code: (d.code || txt(row, '.ocSrc .ocCode') || (article && article.dataset.code) || '').replace(/\s+/g, ' ').trim(),
            name: (d.name || txt(row, '.ocSrc .ocName') || (article ? txt(article, '.tcTitle .nm') : '')).trim(),
            section: (d.sec || txt(row, '.ocSec')).trim(),
            hours: (d.hrs || txt(row, '.ocSrc .ocHrs')).trim(),
            type: (d.act || txt(row, '.ocAct')).trim(),
            status,
            campus,
            instructor: hiddenVal(row, 'instructor') || txt(row, '.ocIns'),
            detailsRaw: hiddenVal(row, 'section') || (timesEl && timesEl.value ? timesEl.value.trim() : ''),
            examPeriodId: hiddenVal(row, 'examPeriod')
        };
    }

    function buildCourses(rawRows) {
        const coursesData = [];
        let lastTheoreticalCourse = null;
        rawRows.forEach(r => {
            const { code, name, section } = r;
            if (!(name && code && section)) return;
            if (lastTheoreticalCourse && code !== lastTheoreticalCourse.code) lastTheoreticalCourse = null;
            let hours = r.hours;
            let examPeriodId = r.examPeriodId;
            const type = r.type;
            const isPractical = type && (type.includes('عملي') || type.includes('تدريب') || type.includes('تمارين'));
            if (isPractical && lastTheoreticalCourse && lastTheoreticalCourse.code === code) {
                if (!hours || hours.trim() === '0' || hours.trim() === '') hours = lastTheoreticalCourse.hours;
                if (!examPeriodId) examPeriodId = lastTheoreticalCourse.examPeriodId;
            }
            const timeDetails = parseTimeDetails(r.detailsRaw);
            const courseInfo = {
                code,
                name,
                section,
                time: timeDetails.timeText,
                location: timeDetails.location,
                instructor: r.instructor || 'غير محدد',
                examPeriodId: examPeriodId || null,
                hours: hours || '0',
                type: type || 'نظري',
                status: r.status || 'غير معروف',
                campus: r.campus || 'غير معروف'
            };
            coursesData.push(courseInfo);
            if (!isPractical) lastTheoreticalCourse = { code: courseInfo.code, hours: courseInfo.hours, examPeriodId: examPeriodId };
        });
        return coursesData;
    }

    function collectRows() {
        const newRows = document.querySelectorAll('.ocSRow');
        if (newRows.length > 0) return Array.from(newRows).map(readNewRow);
        const oldRows = document.querySelectorAll('tr.ROW1, tr.ROW2');
        if (oldRows.length > 0) return Array.from(oldRows).map(readOldRow);
        const seen = new Set();
        const out = [];
        document.querySelectorAll('input[type="hidden"][id$=":section"]').forEach(inp => {
            const box = inp.closest('[data-sec]') || inp.closest('tr') || inp.parentElement;
            if (!box || seen.has(box)) return;
            seen.add(box);
            out.push(box.dataset && box.dataset.sec ? readNewRow(box) : readOldRow(box));
        });
        return out;
    }

    setTimeout(() => {
        const rawRows = collectRows();
        if (rawRows.length === 0) {
            alert("فشل استخراج البيانات.\n\nلم يتم العثور على أي مقررات.\n\nتأكد من أنك في صفحة 'المقررات المطروحة' بعد أن تقوم بالبحث.");
            return;
        }
        const courses = buildCourses(rawRows);
        if (courses && courses.length > 0) {
            sessionStorage.setItem(TEMP_STORAGE_KEY, JSON.stringify(courses));
            const viewerWindow = window.open(VIEWER_URL, 'QU_Schedule_Viewer');
            if (!viewerWindow || viewerWindow.closed || typeof viewerWindow.closed === 'undefined') {
                alert("فشل فتح نافذة العارض.\n\nالرجاء السماح بالنوافذ المنبثقة (Pop-ups) لهذا الموقع والمحاولة مرة أخرى.");
                sessionStorage.removeItem(TEMP_STORAGE_KEY);
                return;
            }
            const messageHandler = (event) => {
                if (event.source === viewerWindow && event.data === 'request_schedule_data') {
                    const storedData = sessionStorage.getItem(TEMP_STORAGE_KEY);
                    if (storedData) {
                        viewerWindow.postMessage({ type: 'universityCoursesData', data: JSON.parse(storedData) }, new URL(VIEWER_URL).origin);
                        sessionStorage.removeItem(TEMP_STORAGE_KEY);
                        window.removeEventListener('message', messageHandler);
                    }
                }
            };
            window.addEventListener('message', messageHandler, false);
        } else {
            alert("فشل استخراج البيانات. لم يتم العثور على بيانات يمكن قراءتها في الجدول.");
        }
    }, 1000);
})();
