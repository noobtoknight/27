# Relay | وب‌سایت آزمایشی

مسیر D:\TestWebsite روی Windows 11 Pro. نیازمند Node.js 24 و PowerShell 7، بدون npm و Docker. فایل server.cjs فقط / و /app.js و /style.css و /status را با GET یا HEAD ارائه می‌کند. فایل‌ها هنگام شروع خوانده می‌شوند. بعد از ویرایش سرویس را دوباره راه‌اندازی کنید.

## اجرا در PowerShell
```powershell
Set-Location D:\TestWebsite
pwsh -NoProfile -File .\start.ps1
curl.exe --noproxy "*" http://localhost/status
pwsh -NoProfile -File .\stop.ps1
```
دستور آخر وب‌سرور را متوقف می‌کند. برای تست خصوصی به فرمان شروع گزینه -LocalOnly اضافه کنید. گزینه -Port 8080 پورت داخلی را هم تغییر می‌دهد و برای تغییر صرفاً پورت خارجی لازم نیست. هم‌زمان فقط یک نمونه اجرا کنید. خطاها در server.log ثبت می‌شوند. پس از ری‌استارت ویندوز اجرای دستی لازم است. هنگام تست، رایانه روشن و بیدار بماند.

- http://localhost/ روی همین رایانه
- http://192.168.100.2/ روی شبکه محلی
- http://151.234.223.193/ پس از تنظیم و تأیید دسترسی بیرونی

زمان بر مبنای ساعت ویندوز و uptime از شروع فرایند Node است. مرورگر هر ده ثانیه وضعیت را می‌خواند. IP عمومی مقدار ثبت‌شده در server.cjs است. در صورت تغییر IP آن را به‌روز و سرویس را دوباره اجرا کنید. برای بررسی خروجی بدون پراکسی از دستور زیر استفاده کنید.

```powershell
curl.exe -4 --noproxy "*" https://www.cloudflare.com/cdn-cgi/trace | Select-String '^ip='
Get-NetIPConfiguration -InterfaceAlias Ethernet
Get-NetTCPConnection -State Listen -LocalPort 80
```

## مودم Huawei EG8245W5
پیش از تغییر در http://192.168.100.1 از تنظیمات نسخه پشتیبان بگیرید یا از صفحات مرتبط تصویر خصوصی ذخیره کنید. تنظیمات فعلی را حذف نکنید. WAN IPv4 اتصال INTERNET باید با IP عمومی برابر باشد. اختلاف را ابتدا با مخابرات بررسی کنید. ثابت بودن دائمی نیازمند تأیید سرویس‌دهنده است.

1. در LAN و DHCP Static IP Configuration آدرس 192.168.100.2 را برای MAC کارت Ethernet که با Get-NetAdapter -Name Ethernet دیده می‌شود رزرو کنید. اگر IP تغییر کرد، آدرس در server.cjs و قانون مودم باید یکسان باشند.
2. در Advanced > Forward Rules > IPv4 Port Mapping گزینه New را بزنید. نام منو ممکن است با نسخه نرم‌افزار متفاوت باشد.
3. Enable Port Mapping فعال، Type برابر User-defined، Mapping Name برابر TestWebsite، WAN Name اتصال فعال INTERNET دارای NAT، Internal Host برابر 192.168.100.2. گزینه External Source IP خالی.
4. Add و سپس Protocol برابر TCP، Internal Port از 80 تا 80 و External Port از 80 تا 80. External Source Port Number خالی. Apply را بزنید. از DMZ یا مدیریت مودم از اینترنت استفاده نکنید.
5. با گوشی و دیتای سیم‌کارت، وای‌فای و VPN خاموش، http://151.234.223.193/ و /status را بررسی کنید. نمایش Relay و افزایش uptime را چک کنید. تست از داخل شبکه ممکن است به NAT loopback وابسته باشد.
6. اگر تست داخلی از دستگاه دوم موفق بود ولی بیرونی شکست خورد، WAN و تداخل پورت با مدیریت مودم و محدودیت ISP را بررسی کنید. برای آزمایش جایگزین همان قانون را ویرایش کنید و فقط External Port را به 8080 تا 8080 تغییر دهید. آدرس http://151.234.223.193:8080/ است. پورت داخلی همان 80 بماند. اگر منو قفل است از مخابرات دسترسی بخواهید.

## امنیت و بازگشت
فایروال فعال است و روی پروفایل Public از قبل مجوز عمومی Node دارد. قانون جدیدی لازم نشد. برای عیب‌یابی ابتدا از دستگاه دیگری در LAN تست کنید. فایروال را خاموش نکنید. سرویس فقط به IPv4 لوپ‌بک و Ethernet مشخص‌شده متصل می‌شود. HTTP رمزنگاری ندارد. هیچ رمز، فایل خصوصی یا داده حساس وارد نکنید. برای پایان آزمایش ابتدا قانون TestWebsite مودم را حذف کنید، سپس stop.ps1 را اجرا کنید. رزرو DHCP جدید را در صورت نیاز برگردانید. قبل از ویرایش بعدی git status و git log را ببینید و از تغییرات مهم commit یا نسخه پشتیبان بگیرید.

