(function () {
  if (!window.ApexCharts) return;
  var root = document.documentElement;
  function token(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }
  function mode() { return root.dataset.theme === "dark" ? "dark" : "light"; }
  function base() {
    return {
      chart: { height: "100%", fontFamily: "inherit", toolbar: { show: false }, zoom: { enabled: false }, background: "transparent" },
      theme: { mode: mode() },
      grid: { borderColor: token("--color-border"), strokeDashArray: 4 },
      tooltip: { theme: mode() },
    };
  }
  function areaOptions(def) {
    var b = base(), c1 = token(def.colors[0]), c2 = token(def.colors[1] || def.colors[0]), muted = token("--color-muted-foreground"), border = token("--color-border");
    return Object.assign(b, {
      chart: Object.assign({}, b.chart, { type: "area" }),
      colors: [c1, c2],
      series: def.series,
      xaxis: { categories: def.categories, axisBorder: { color: border }, axisTicks: { color: border }, labels: { style: { colors: muted } } },
      yaxis: { labels: { style: { colors: muted } } },
      dataLabels: { enabled: false },
      stroke: { curve: "smooth", width: 2 },
      fill: { type: "gradient", gradient: { gradientToColors: [c1, c2], opacityFrom: 0.35, opacityTo: 0.04, stops: [0, 90, 100] } },
      legend: { show: false },
    });
  }
  function barOptions(def) {
    var b = base(), color = token(def.color || "--color-primary"), muted = token("--color-muted-foreground"), border = token("--color-border");
    return Object.assign(b, {
      chart: Object.assign({}, b.chart, { type: "bar" }),
      colors: [color],
      series: def.series,
      plotOptions: { bar: { borderRadius: 7, columnWidth: "42%" } },
      xaxis: { categories: def.categories, axisBorder: { color: border }, axisTicks: { color: border }, labels: { style: { colors: muted } } },
      yaxis: { labels: { style: { colors: muted } } },
      dataLabels: { enabled: false },
      legend: { show: false },
    });
  }
  function donutOptions(def) {
    var b = base();
    return Object.assign(b, {
      chart: Object.assign({}, b.chart, { type: "donut" }),
      labels: def.labels,
      series: def.series,
      colors: def.colors.map(token),
      stroke: { width: 0 },
      dataLabels: { enabled: false },
      legend: { position: "bottom", labels: { colors: token("--color-muted-foreground") } },
      plotOptions: { pie: { donut: { size: "68%" } } },
    });
  }
  var DEFS = {
    analyticsTraffic: { type: "area", colors: ["--color-primary", "--color-info"], categories: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], series: [{ name: "Sessions", data: [4200, 5100, 4800, 6200, 5900, 7400, 8100] }, { name: "Conversions", data: [210, 260, 240, 320, 300, 390, 430] }] },
    analyticsSources: { type: "donut", labels: ["Organic", "Direct", "Referral", "Social"], series: [44, 26, 18, 12], colors: ["--color-primary", "--color-success", "--color-warning", "--color-info"] },
    ecommerceSales: { type: "bar", color: "--color-primary", categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"], series: [{ name: "Sales ($k)", data: [12, 18, 15, 24, 22, 29, 34] }] },
    ecommerceStatus: { type: "donut", labels: ["Completed", "Processing", "Pending", "Refunded"], series: [64, 22, 10, 4], colors: ["--color-success", "--color-primary", "--color-warning", "--color-danger"] },
    financeCash: { type: "area", colors: ["--color-primary", "--color-danger"], categories: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan"], series: [{ name: "Revenue ($k)", data: [32, 34, 36, 35, 39, 41, 43, 46] }, { name: "Expenses ($k)", data: [18, 19, 17, 20, 19, 21, 20, 22] }] },
    financeBudget: { type: "bar", color: "--color-warning", categories: ["Payroll", "Ops", "Marketing", "R&D", "Tools"], series: [{ name: "Budget ($k)", data: [22, 8, 12, 9, 4] }] },
    crmPipeline: { type: "bar", color: "--color-primary", categories: ["Lead", "Qualified", "Proposal", "Negotiation", "Won"], series: [{ name: "Value ($k)", data: [120, 220, 180, 140, 95] }] },
    crmWin: { type: "donut", labels: ["Won", "Open", "Lost"], series: [38, 44, 18], colors: ["--color-success", "--color-primary", "--color-danger"] },
  };
  var charts = [];
  function buildAll() {
    charts.forEach(function (c) { try { c.destroy(); } catch (e) {} });
    charts = [];
    Object.keys(DEFS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = "";
      var inner = document.createElement("div"); inner.style.height = "100%"; el.appendChild(inner);
      var def = DEFS[id], opts = def.type === "area" ? areaOptions(def) : def.type === "bar" ? barOptions(def) : donutOptions(def);
      var ch = new ApexCharts(inner, opts); ch.render(); charts.push(ch);
    });
    document.querySelectorAll(".sparkline[data-values]").forEach(function (el) {
      var data = el.dataset.values.split(",").map(function (x) { return Number(x.trim()); });
      var color = token(el.dataset.color || "--color-primary");
      el.innerHTML = "";
      var ch = new ApexCharts(el, {
        chart: { type: "area", height: 88, sparkline: { enabled: true }, background: "transparent" },
        theme: { mode: mode() }, colors: [color],
        series: [{ name: "Trend", data: data }],
        stroke: { curve: "smooth", width: 2 },
        fill: { type: "gradient", gradient: { gradientToColors: [color], opacityFrom: 0.35, opacityTo: 0, stops: [0, 100] } },
        tooltip: { theme: mode() },
      });
      ch.render(); charts.push(ch);
    });
  }
  window.addEventListener("stisla:themechange", function () { setTimeout(buildAll, 60); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildAll);
  else buildAll();
})();
