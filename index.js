const puppeteer = require('puppeteer');

// ==================== 监控配置区域 ====================
const monitors = [
  {
    name: '我的主应用 (adkynet)',
    url: 'https://www.freetime.adkynet.eu/',
    interval: 300 // 300秒 = 5分钟
  },
  {
    name: '我的主应用 (craftserv)',
    url: 'https://theone.craftserv.fr/',
    interval: 600 // 600秒 = 10分钟
  }
];
// ====================================================

function formatTime() {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

let browserInstance = null;

async function getBrowser() {
  if (!browserInstance) {
    browserInstance = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-blink-features=AutomationControlled',
        '--window-size=1280,800'
      ],
      ignoreDefaultArgs: ['--enable-automation']
    });
  }
  return browserInstance;
}

// 使用真实浏览器内核执行单次访问（带重试与内容诊断）
async function pingUrl(target, isRetry = false) {
  const { name, url } = target;
  const startTime = Date.now();
  let page = null;
  
  try {
    const browser = await getBrowser();
    page = await browser.newPage();

    await page.setViewport({ width: 1280, height: 800 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

    const response = await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: 35000 
    });

    const status = response ? response.status() : 0;
    const duration = Date.now() - startTime;

    if (status >= 200 && status < 400) {
      console.log(`[${formatTime()}] ✅ [成功] ${name} (${url}) - 状态码: ${status} - 耗时: ${duration}ms (真实浏览器唤醒${isRetry ? ' - 重试成功' : ''})`);
    } else {
      // 抓取页面标题和部分文本，用于诊断 503 的真实原因
      const pageTitle = await page.title().catch(() => '无法获取标题');
      const pageText = await page.evaluate(() => document.body ? document.body.innerText.substring(0, 200) : '空页面').catch(() => '无法读取正文');

      console.log(`[${formatTime()}] ⚠️ [服务端异常] ${name} (${url}) - 状态码: ${status} - 耗时: ${duration}ms`);
      console.log(`   👉 网页标题: ${pageTitle.trim()}`);
      console.log(`   👉 网页摘要: ${pageText.replace(/\s+/g, ' ').trim()}`);

      // 如果遇到 503 且未重试过，等待 7 秒后自动重试一次
      if (!isRetry && status === 503 && url.includes('freetime.adkynet.eu')) {
        console.log(`[${formatTime()}] 🔄 [唤醒中] ${name} 遇到 503，7秒后再次尝试...`);
        if (page) await page.close().catch(() => {});
        setTimeout(() => {
          pingUrl(target, true);
        }, 7000);
        return;
      }
    }
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`[${formatTime()}] ❌ [访问失败] ${name} (${url}) - 原因: ${error.message} - 耗时: ${duration}ms`);
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
  }
}

function startMonitor(target) {
  const { name, url, interval } = target;
  console.log(`[${formatTime()}] 🚀 启动浏览器监控任务: [${name}] -> 目标: ${url} (间隔: ${interval}秒)`);

  pingUrl(target);

  setInterval(() => {
    pingUrl(target);
  }, interval * 1000);
}

function init() {
  console.log('==================================================');
  console.log('   Node.js 浏览器内核多任务 Uptime 监控服务已启动   ');
  console.log('==================================================');
  
  if (monitors.length === 0) {
    console.log('⚠️ 警告：当前没有配置任何监控网址。');
    return;
  }

  monitors.forEach(monitor => {
    startMonitor(monitor);
  });
}

init();