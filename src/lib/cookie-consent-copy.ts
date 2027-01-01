import type { Locale } from "@/i18n/config";

export type CookieCopy = {
  title: string; intro: string; reject: string; accept: string; preferences: string;
  settingsTitle: string; settingsIntro: string; essential: string; always: string;
  analytics: string; advertising: string; analyticsShort: string; advertisingShort: string;
  save: string; close: string; policy: string; privacy: string; change: string;
  reloadNote: string; policyIntro: string; essentialBody: string;
  analyticsBody: string; advertisingBody: string; choiceBody: string; privacyAddendum: string;
};

export const COOKIE_COPY: Record<Locale, CookieCopy> = {
  en: {
    title:"Your privacy choices", intro:"We use essential cookies to run the shop. With your permission, we use analytics and advertising cookies.",
    reject:"Reject optional", accept:"Accept all", preferences:"Preferences",
    settingsTitle:"Cookie preferences", settingsIntro:"Choose which optional cookies to allow.",
    essential:"Essential", always:"Always active", analytics:"Analytics", advertising:"Advertising",
    analyticsShort:"Understand how the shop is used.", advertisingShort:"Measure ads and personalize advertising.",
    save:"Save preferences", close:"Close", policy:"Cookie policy", privacy:"Privacy policy", change:"Cookie settings",
    reloadNote:"Turning off previously accepted tracking may reload this page. Your shopping cart is kept; finish any unsaved form first.",
    policyIntro:"This policy explains cookies and similar browser storage used by Sisters Flowers, what they do and how you can choose. Optional tracking is off until you consent.",
    essentialBody:"We use first-party storage to remember your shop city (sf_city), language (sf_locale), cart (sf-cart-v3), account session, security, order context and privacy choice (sf_cookie_consent). These are necessary to provide requested functions. City and language preferences may last up to one year; the cart stays on your device until cleared or ordered; login, security and order cookies expire according to the relevant session or feature. The consent record stores the policy version, your choices and time for up to 180 days.",
    analyticsBody:"Only with analytics consent, Google Tag Manager and Google Analytics 4 measure visits, product and checkout interactions and purchases. Google may process device, browser, IP-derived location, page identifiers and usage information. GA cookies (_ga, _ga_*) can typically persist up to two years unless configured otherwise; campaign context uses session storage and purchase deduplication uses local storage. The optional Google store-rating widget may also load with analytics consent. Google Customer Reviews' separate post-order survey is covered in our privacy policy.",
    advertisingBody:"Only with advertising consent do we allow Google advertising storage, advertising user data and personalization signals for connected Google Ads services. If configured and consented, advertising services may use click identifiers, cookies, conversion data and hashed contact information for measurement or relevant ads. Advertising cookies such as _gcl_* typically last up to 90 days, depending on provider settings. We do not enable a new advertising platform simply because you consent.",
    choiceBody:"Use Cookie settings in the footer or on this page to reject, accept or change each optional purpose at any time. Declining does not prevent shopping, checkout or payment. Withdrawal stops future optional tracking and clears accessible first-party measurement or advertising cookies and associated browser storage; records already collected are handled under our privacy policy. We keep your preference for up to 180 days and ask again if the policy version changes. Contact us for data rights or questions.",
    privacyAddendum:"For optional analytics and advertising, we request separate consent before enabling tracking. Google may process permitted information outside Vietnam; see the cookie policy for purposes, storage periods, recipients and how to withdraw your choices.",
  },
  vi: {
    title:"Lựa chọn quyền riêng tư",intro:"Chúng tôi dùng cookie thiết yếu để cửa hàng hoạt động. Cookie phân tích và quảng cáo chỉ được sử dụng khi bạn đồng ý.",
    reject:"Từ chối không thiết yếu",accept:"Chấp nhận tất cả",preferences:"Tùy chọn",
    settingsTitle:"Tùy chọn cookie",settingsIntro:"Chọn các cookie không thiết yếu mà bạn muốn cho phép.",
    essential:"Thiết yếu",always:"Luôn hoạt động",analytics:"Phân tích",advertising:"Quảng cáo",
    analyticsShort:"Hiểu cách khách hàng sử dụng cửa hàng.",advertisingShort:"Đo lường và cá nhân hóa quảng cáo.",
    save:"Lưu tùy chọn",close:"Đóng",policy:"Chính sách cookie",privacy:"Chính sách bảo mật",change:"Cài đặt cookie",
    reloadNote:"Khi tắt theo dõi đã chấp nhận, trang có thể tải lại. Giỏ hàng được giữ nguyên; hãy hoàn tất biểu mẫu chưa lưu trước.",
    policyIntro:"Chính sách này giải thích cookie và bộ nhớ trình duyệt mà Sisters Flowers sử dụng, mục đích và cách lựa chọn. Tính năng theo dõi không thiết yếu được tắt cho đến khi bạn đồng ý.",
    essentialBody:"Bộ nhớ bên thứ nhất lưu thành phố (sf_city), ngôn ngữ (sf_locale), giỏ hàng (sf-cart-v3), phiên đăng nhập, bảo mật, ngữ cảnh đơn hàng và lựa chọn riêng tư (sf_cookie_consent). Các mục này cần thiết để cung cấp chức năng bạn yêu cầu. Thành phố và ngôn ngữ có thể được lưu tối đa một năm; giỏ hàng nằm trên thiết bị đến khi xóa hoặc đặt hàng; cookie đăng nhập, bảo mật và đơn hàng hết hạn theo phiên hoặc chức năng. Bản ghi đồng ý lưu phiên bản chính sách, lựa chọn và thời điểm tối đa 180 ngày.",
    analyticsBody:"Chỉ khi bạn đồng ý phân tích, Google Tag Manager và Google Analytics 4 đo lượt truy cập, tương tác sản phẩm, thanh toán và mua hàng. Google có thể xử lý thiết bị, trình duyệt, vị trí suy ra từ IP, mã trang và thông tin sử dụng. Cookie _ga, _ga_* thường tồn tại tối đa hai năm nếu không có cấu hình khác; ngữ cảnh chiến dịch dùng bộ nhớ phiên và chống trùng giao dịch dùng bộ nhớ cục bộ. Tiện ích đánh giá cửa hàng Google có thể tải khi có đồng ý phân tích. Khảo sát Google Customer Reviews riêng sau đặt hàng được mô tả trong chính sách bảo mật.",
    advertisingBody:"Chỉ khi bạn đồng ý quảng cáo, chúng tôi cho phép lưu trữ quảng cáo, dữ liệu người dùng cho quảng cáo và tín hiệu cá nhân hóa của Google Ads được kết nối. Khi được cấu hình và đồng ý, dịch vụ quảng cáo có thể dùng mã nhấp, cookie, dữ liệu chuyển đổi và thông tin liên hệ đã băm để đo lường hoặc hiển thị quảng cáo phù hợp. Cookie như _gcl_* thường tối đa 90 ngày tùy cấu hình. Việc đồng ý không tự động kích hoạt nền tảng quảng cáo mới.",
    choiceBody:"Dùng Cài đặt cookie ở cuối trang hoặc trên trang này để chấp nhận, từ chối hoặc đổi từng mục đích. Từ chối không cản trở việc mua, đặt hàng hay thanh toán. Rút lại đồng ý dừng theo dõi tùy chọn sau đó và xóa các cookie cùng bộ nhớ bên thứ nhất có thể truy cập; dữ liệu đã thu thập được xử lý theo chính sách bảo mật. Lựa chọn lưu tối đa 180 ngày và được hỏi lại khi đổi phiên bản chính sách. Liên hệ chúng tôi để thực hiện quyền về dữ liệu hoặc hỏi thêm.",
    privacyAddendum:"Đối với phân tích và quảng cáo tùy chọn, chúng tôi xin đồng ý riêng trước khi bật theo dõi. Google có thể xử lý thông tin được phép ngoài Việt Nam; xem chính sách cookie để biết mục đích, thời hạn lưu, bên nhận và cách rút lại đồng ý.",
  },
  ru: {
    title:"Ваши настройки конфиденциальности",intro:"Необходимые файлы cookie обеспечивают работу магазина. С вашего разрешения мы используем аналитические и рекламные cookie.",
    reject:"Отклонить необязательные",accept:"Принять все",preferences:"Настройки",
    settingsTitle:"Настройки cookie",settingsIntro:"Выберите, какие необязательные cookie разрешить.",
    essential:"Необходимые",always:"Всегда активны",analytics:"Аналитика",advertising:"Реклама",
    analyticsShort:"Помогает понять, как используется магазин.",advertisingShort:"Измерение и персонализация рекламы.",
    save:"Сохранить настройки",close:"Закрыть",policy:"Политика cookie",privacy:"Конфиденциальность",change:"Настройки cookie",
    reloadNote:"Отключение ранее разрешённого отслеживания может перезагрузить страницу. Корзина сохранится; сначала завершите несохранённую форму.",
    policyIntro:"Здесь описаны файлы cookie и хранилище браузера Sisters Flowers, их назначение и ваш выбор. Необязательное отслеживание выключено до согласия.",
    essentialBody:"Собственное хранилище запоминает город (sf_city), язык (sf_locale), корзину (sf-cart-v3), сеанс входа, безопасность, контекст заказа и выбор конфиденциальности (sf_cookie_consent). Это необходимо для запрошенных функций. Город и язык хранятся до года, корзина — на устройстве до очистки или заказа; сроки входа, безопасности и заказа зависят от сеанса или функции. Запись согласия содержит версию политики, выбор и время до 180 дней.",
    analyticsBody:"Только с согласием на аналитику Google Tag Manager и Google Analytics 4 измеряют посещения, действия с товарами, оформление и покупки. Google может обрабатывать устройство, браузер, приблизительное местоположение по IP, страницы и действия. Cookie _ga и _ga_* обычно хранятся до двух лет, если не настроено иначе; контекст кампаний — в хранилище сеанса, защита от повторной отправки покупок — в локальном хранилище. Виджет рейтинга Google также может загружаться с согласием на аналитику. Отдельный опрос Google Customer Reviews после заказа описан в политике конфиденциальности.",
    advertisingBody:"Только с согласием на рекламу разрешаются рекламное хранилище, рекламные пользовательские данные и сигналы персонализации связанных сервисов Google Ads. При настройке и согласии рекламные сервисы могут использовать идентификаторы кликов, cookie, конверсии и хешированные контакты для измерения или показа релевантной рекламы. Cookie _gcl_* обычно действуют до 90 дней в зависимости от настроек. Согласие не включает новую рекламную платформу автоматически.",
    choiceBody:"В любой момент откройте настройки cookie внизу сайта или на этой странице и измените каждый необязательный пункт. Отказ не мешает покупкам и оплате. Отзыв прекращает дальнейшее необязательное отслеживание и удаляет доступные собственные cookie и хранилище аналитики и рекламы; ранее собранные данные обрабатываются согласно политике конфиденциальности. Выбор сохраняется до 180 дней; при обновлении версии политики мы спросим снова. Свяжитесь с нами по вопросам прав на данные.",
    privacyAddendum:"Перед включением необязательной аналитики и рекламы мы отдельно запрашиваем согласие. Google может обрабатывать разрешённые данные за пределами Вьетнама; детали целей, сроков, получателей и отзыва согласия — в политике cookie.",
  },
  ko: {
    title:"개인정보 선택",intro:"매장 운영에는 필수 쿠키를 사용합니다. 동의하신 경우에만 분석 및 광고 쿠키를 사용합니다.",
    reject:"선택 쿠키 거부",accept:"모두 허용",preferences:"설정",
    settingsTitle:"쿠키 설정",settingsIntro:"허용할 선택 쿠키를 고르세요.",
    essential:"필수",always:"항상 활성화",analytics:"분석",advertising:"광고",
    analyticsShort:"매장 이용 방식을 파악합니다.",advertisingShort:"광고 측정 및 개인화에 사용합니다.",
    save:"설정 저장",close:"닫기",policy:"쿠키 정책",privacy:"개인정보 처리방침",change:"쿠키 설정",
    reloadNote:"이미 허용한 추적을 끄면 페이지가 새로고침될 수 있습니다. 장바구니는 유지되며, 저장하지 않은 양식을 먼저 완료하세요.",
    policyIntro:"이 정책은 Sisters Flowers의 쿠키와 브라우저 저장소, 사용 목적 및 선택 방법을 설명합니다. 선택 추적은 동의 전까지 꺼져 있습니다.",
    essentialBody:"자체 저장소는 도시(sf_city), 언어(sf_locale), 장바구니(sf-cart-v3), 로그인 세션, 보안, 주문 정보 및 개인정보 선택(sf_cookie_consent)을 기억합니다. 요청한 기능에 필요합니다. 도시와 언어는 최대 1년, 장바구니는 삭제하거나 주문할 때까지 기기에 저장됩니다. 로그인, 보안 및 주문 쿠키는 세션이나 기능에 따라 만료됩니다. 동의 기록은 정책 버전, 선택 및 시간을 최대 180일 보관합니다.",
    analyticsBody:"분석에 동의한 경우에만 Google Tag Manager와 Google Analytics 4가 방문, 상품 이용, 결제 과정 및 구매를 측정합니다. Google은 기기, 브라우저, IP 기반 위치, 페이지 식별자 및 이용 정보를 처리할 수 있습니다. _ga 및 _ga_* 쿠키는 별도 설정이 없다면 일반적으로 최대 2년 유지됩니다. 캠페인은 세션 저장소, 구매 중복 방지는 로컬 저장소를 사용합니다. Google 매장 평가 위젯도 분석 동의 시 로드될 수 있습니다. 주문 후 별도 Google Customer Reviews 설문은 개인정보 처리방침에 설명되어 있습니다.",
    advertisingBody:"광고에 동의한 경우에만 연결된 Google Ads 서비스의 광고 저장소, 광고 사용자 데이터 및 개인화 신호를 허용합니다. 설정되고 동의한 경우 광고 서비스는 클릭 식별자, 쿠키, 전환 데이터 및 해시 처리된 연락처를 광고 측정이나 관련 광고에 사용할 수 있습니다. _gcl_* 같은 광고 쿠키는 설정에 따라 일반적으로 최대 90일 유지됩니다. 동의만으로 새로운 광고 플랫폼을 활성화하지 않습니다.",
    choiceBody:"사이트 하단 또는 이 페이지의 쿠키 설정에서 언제든지 각 선택 목적에 동의하거나 거부하고 변경할 수 있습니다. 거부해도 쇼핑과 결제에 지장이 없습니다. 동의를 철회하면 이후 선택 추적이 중단되고 접근 가능한 자체 분석·광고 쿠키와 저장소가 삭제됩니다. 이미 수집된 정보는 개인정보 처리방침에 따릅니다. 선택은 최대 180일 저장되며 정책 버전이 바뀌면 다시 묻습니다. 데이터 권리나 문의는 매장에 연락해 주세요.",
    privacyAddendum:"선택 분석 및 광고 추적을 활성화하기 전에 별도로 동의를 요청합니다. Google은 허용된 정보를 베트남 외부에서 처리할 수 있습니다. 목적, 보관 기간, 수신자 및 동의 철회 방법은 쿠키 정책을 참고하세요.",
  },
  zh: {
    title:"您的隐私选择",intro:"我们使用必要 Cookie 维持商店运行。仅在您同意后使用分析和广告 Cookie。",
    reject:"拒绝非必要 Cookie",accept:"全部接受",preferences:"偏好设置",
    settingsTitle:"Cookie 偏好设置",settingsIntro:"选择您希望允许的非必要 Cookie。",
    essential:"必要",always:"始终启用",analytics:"分析",advertising:"广告",
    analyticsShort:"了解商店的使用情况。",advertisingShort:"衡量广告效果并提供个性化广告。",
    save:"保存偏好",close:"关闭",policy:"Cookie 政策",privacy:"隐私政策",change:"Cookie 设置",
    reloadNote:"关闭之前同意的跟踪可能刷新页面。购物车会保留；请先完成未保存的表单。",
    policyIntro:"本政策解释 Sisters Flowers 使用的 Cookie 和浏览器存储、用途及您的选择。在您同意前，非必要跟踪默认关闭。",
    essentialBody:"第一方存储用于记住城市（sf_city）、语言（sf_locale）、购物车（sf-cart-v3）、登录会话、安全、订单上下文及隐私选择（sf_cookie_consent）。这些是提供您请求的功能所必需的。城市和语言最多保留一年；购物车在设备上保留至清除或下单；登录、安全和订单 Cookie 按会话或功能到期。选择记录保存政策版本、选择和时间，最长180天。",
    analyticsBody:"仅经您同意分析后，Google Tag Manager 和 Google Analytics 4 才衡量访问、商品互动、结账及购买。Google 可能处理设备、浏览器、IP 推断的地区、页面标识和使用信息。除非另有配置，_ga 和 _ga_* 通常最多保留两年；营销来源使用会话存储，购买去重使用本地存储。Google 店铺评分小组件也可能在分析同意后加载。订单后单独的 Google Customer Reviews 调查见隐私政策。",
    advertisingBody:"仅经广告同意后，我们允许关联 Google Ads 服务的广告存储、广告用户数据及个性化信号。在已配置且获得同意时，广告服务可能使用点击标识、Cookie、转化数据及哈希处理的联系方式来衡量广告或展示相关广告。_gcl_* 等广告 Cookie 通常依配置最长保留90天。同意不会自动启用新的广告平台。",
    choiceBody:"您可随时通过网站页脚或本页面的 Cookie 设置，接受、拒绝或更改每项非必要用途。拒绝不影响购物、下单或付款。撤回同意将停止之后的非必要跟踪，并清除可访问的第一方分析和广告 Cookie 及存储；已收集数据按隐私政策处理。选择最多保存180天，政策版本更新后会重新询问。如有数据权利请求或疑问，请联系我们。",
    privacyAddendum:"我们在启用非必要分析及广告跟踪前分别征求同意。Google 可能在越南境外处理获得许可的信息；用途、保存期限、接收方及撤回方式详见 Cookie 政策。",
  },
};
