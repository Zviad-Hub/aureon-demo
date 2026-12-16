(()=> {
  'use strict';
  const KEY='aureon_language_v1';
  const supported=['ka','en','ru'];
  const words={
    'მენიუ':['Menu','Меню'],
    'მენიუს გახსნა':['Open menu','Открыть меню'],
    'მენიუს დახურვა':['Close menu','Закрыть меню'],
    'დახურვა':['Close','Закрыть'],
    '👤 კაბინეტი':['👤 Account','👤 Кабинет'],
    '♫ ხმა: გამორთ.':['♫ Sound: off','♫ Звук: выкл.'],
    '♫ ხმა: ჩართულია':['♫ Sound: on','♫ Звук: вкл.'],
    'პირველად თამაშობ?':['First time playing?','Играете впервые?'],
    'აქ ყველაფერი საცდელია — რეალური ფული არ გამოიყენება.':['Everything here is a demo — no real money is used.','Здесь всё работает в демо-режиме — реальные деньги не используются.'],
    'როგორ ვითამაშო?':['How to play?','Как играть?'],
    'აღმოაჩინე შენი შემდეგი თამაში':['Discover your next game','Откройте для себя следующую игру'],
    'სლოტები, სამაგიდო თამაშები და ახალი სამყაროები — ერთ სივრცეში.':['Slots, table games and new worlds — all in one place.','Слоты, настольные игры и новые миры — в одном месте.'],
    'ყველა თამაშის ნახვა':['Explore all games','Все игры'],
    'თამაშების კატეგორიები':['Game categories','Категории игр'],
    'ყველა თამაში':['All games','Все игры'],
    'თამაშის ძებნა…':['Search games…','Поиск игр…'],
    'თამაშის ძებნა':['Search games','Поиск игр'],
    'თამაშის დაწყება':['Play now','Начать игру'],
    'სლოტი · სამი იდუმალი სამყარო':['Slot · three mysterious worlds','Слот · три загадочных мира'],
    '5×3 სლოტი · სამი იდუმალი სამყარო':['5×3 slot · three mysterious worlds','Слот 5×3 · три загадочных мира'],
    '5×3 სლოტი · 10 მოგების ხაზი · სატესტო რეჟიმი':['5×3 slot · 10 paylines · demo mode','Слот 5×3 · 10 линий · демо-режим'],
    '5×3 სლოტი · 25 მოგების ხაზი · ეგვიპტური სამყარო':['5×3 slot · 25 paylines · Egyptian world','Слот 5×3 · 25 линий · мир Египта'],
    'EGT სლოტები':['EGT Slots','Слоты EGT'],
    'EGT სამაგიდო თამაშები':['EGT Table Games','Настольные игры EGT'],
    'პროვაიდერის თამაშების კოლექცია':['Provider game collection','Коллекция игр провайдера'],
    'სამაგიდო თამაშების კატალოგი':['Table games collection','Каталог настольных игр'],
    'ნარდი':['Backgammon','Нарды'],
    'მოკლე ნარდი · შენ vs კომპიუტერი':['Short backgammon · You vs computer','Короткие нарды · Вы против компьютера'],
    'რულეტკა':['Roulette','Рулетка'],
    'კლასიკური სამაგიდო თამაში':['Classic table game','Классическая настольная игра'],
    'ბლექჯეკი':['Blackjack','Блэкджек'],
    'ბარათების კლასიკური თამაში':['Classic card game','Классическая карточная игра'],
    'ბაკარა':['Baccarat','Баккара'],
    'პოკერი':['Poker','Покер'],
    'პოკერის თამაშების სივრცე':['Poker games','Игры в покер'],
    'სწრაფი თამაშის რეჟიმი':['Fast-paced game mode','Быстрый игровой режим'],
    'პირდაპირი თამაშები პროვაიდერის მეშვეობით':['Live games through provider','Игры с провайдером в прямом эфире'],
    'ინტეგრაციის შემდეგ':['Coming after integration','После интеграции'],
    'აირჩიე ბარათი თამაშის გასახსნელად.':['Choose a card to open a game.','Выберите карточку, чтобы открыть игру.'],
    'ანგარიშის შექმნა':['Create account','Создать аккаунт'],
    'AUREON — ანგარიშის შექმნა':['AUREON — Create account','AUREON — Создание аккаунта'],
    'რეგისტრაცია ელფოსტითა და პაროლით.':['Register with email and password.','Регистрация по электронной почте и паролю.'],
    'მომხმარებლის სახელი':['Username','Имя пользователя'],
    'ელფოსტა':['Email','Электронная почта'],
    'პაროლი':['Password','Пароль'],
    'ქვეყანა':['Country','Страна'],
    'საქართველო':['Georgia','Грузия'],
    'თურქეთი':['Turkey','Турция'],
    'რუსეთი':['Russia','Россия'],
    'სხვა ქვეყანა':['Other country','Другая страна'],
    'სასურველი საფულე':['Preferred wallet','Предпочитаемый кошелёк'],
    'სხვა EVM საფულე':['Other EVM wallet','Другой EVM-кошелёк'],
    'ჯერ არ მაქვს':['I don’t have one yet','Пока нет'],
    'უკვე მაქვს ანგარიში — შესვლა':['Already have an account — Sign in','Уже есть аккаунт — Войти'],
    'შესვლა':['Sign in','Войти'],
    'AUREON — შესვლა':['AUREON — Sign in','AUREON — Вход'],
    'დამიმახსოვრე ამ მოწყობილობაზე':['Remember me on this device','Запомнить на этом устройстве'],
    'პაროლის აღდგენა':['Reset password','Восстановить пароль'],
    'ახალი ანგარიშის შექმნა':['Create a new account','Создать новый аккаунт'],
    'გასვლა':['Sign out','Выйти'],
    'ანგარიშის მდგომარეობა':['Account status','Состояние аккаунта'],
    'ვირტუალური ბალანსი':['Virtual balance','Виртуальный баланс'],
    'მოგებული AUC':['AUC won','Выиграно AUC'],
    'დაკავშირებული საფულე':['Connected wallet','Подключённый кошелёк'],
    'არ არის დაკავშირებული':['Not connected','Не подключён'],
    'ანგარიშის გვერდი':['Account page','Страница аккаунта'],
    'მთავარი მენიუ':['Main menu','Главное меню'],
    'ანგარიშის შემოწმება…':['Checking account…','Проверка аккаунта…'],
    'შედი AUREON ანგარიშში':['Sign in to your AUREON account','Войдите в аккаунт AUREON'],
    'თამაშისთვის ჯერ შედი AUREON ანგარიშში.':['Sign in to your AUREON account to play.','Чтобы играть, сначала войдите в аккаунт AUREON.'],
    'ბალანსი ვერ ჩაიტვირთა':['Balance could not be loaded','Не удалось загрузить баланс'],
    'AUREON ბალანსი ვერ ჩაიტვირთა.':['AUREON balance could not be loaded.','Не удалось загрузить баланс AUREON.'],
    'AUREON დაკავშირებულია':['AUREON connected','AUREON подключён'],
    'ბალანსი:':['Balance:','Баланс:'],
    'კავშირის კონფიგურაცია ვერ ჩაიტვირთა':['Connection configuration could not be loaded','Не удалось загрузить конфигурацию подключения'],
    'ბალანსი არასაკმარისია':['Insufficient balance','Недостаточно средств'],
    'არასაკმარისი AUC ბალანსი.':['Insufficient AUC balance.','Недостаточно средств AUC.'],
    'დატრიალება':['SPIN','ВРАЩАТЬ'],
    'ფსონი':['Stake','Ставка'],
    'მოგება AUC':['AUC winnings','Выигрыш AUC'],
    'მოგება · AUC':['Winnings · AUC','Выигрыш · AUC'],
    'დაუ ×2':['Double ×2','Дау ×2'],
    'სე ×3':['Se ×3','Се ×3'],
    'კომპიუტერი გთავაზობს':['Computer offers','Компьютер предлагает'],
    'თამაშის დაწყება ვერ მოხერხდა.':['Could not start the game.','Не удалось начать игру.'],
    'კომპიუტერი ფიქრობს…':['Computer is thinking…','Компьютер думает…'],
    'კომპიუტერი პასუხობს…':['Computer is responding…','Компьютер отвечает…'],
    'თამაში დაიწყო — შენი სვლაა. გააგორე კამათელი.':['Game started — your turn. Roll the dice.','Игра началась — ваш ход. Бросьте кости.'],
    'შენი სვლაა — გააგორე კამათელი.':['Your turn — roll the dice.','Ваш ход — бросьте кости.'],
    'შენი სვლაა — აირჩიე ქვა.':['Your turn — choose a checker.','Ваш ход — выберите шашку.'],
    'კომპიუტერის სვლაა…':['Computer’s turn…','Ход компьютера…'],
    'კამათელი იგორება…':['Rolling dice…','Бросаем кости…'],
    'კამათლის გაგორება ვერ მოხერხდა.':['Could not roll the dice.','Не удалось бросить кости.'],
    'სვლა მოწმდება AUREON-ის სერვერზე…':['Move is being verified by AUREON server…','Ход проверяется сервером AUREON…'],
    'სვლა ვერ შესრულდა.':['Move failed.','Не удалось выполнить ход.'],
    '🎉 გაიმარჯვე!':['🎉 You won!','🎉 Вы выиграли!'],
    'კომპიუტერმა მოიგო.':['The computer won.','Компьютер выиграл.'],
    'ანგარიშში შესვლა საჭიროა':['Sign-in required','Требуется вход в аккаунт'],
    'შედი AUREON-ის ანგარიშში თამაშის დასაწყებად.':['Sign in to your AUREON account to start playing.','Войдите в аккаунт AUREON, чтобы начать игру.'],
    'ფსონის გაზრდა ვერ მოხერხდა.':['Could not double the stake.','Не удалось увеличить ставку.'],
    'დაუს შეთავაზება იგზავნება…':['Sending double offer…','Отправка предложения удвоить ставку…'],
    'დაუს მიღება…':['Accepting double…','Принятие удвоения…'],
    'დაუს უარყოფა…':['Declining double…','Отклонение удвоения…'],
    'სე შეთავაზება იგზავნება…':['Sending triple offer…','Отправка предложения утроить ставку…'],
    'სე ვერ შესრულდა.':['Triple offer failed.','Не удалось выполнить предложение утроить ставку.'],
    'პასუხი ვერ შესრულდა.':['Action failed.','Не удалось выполнить действие.'],
    'ადმინისტრატორის შესვლა':['Administrator sign in','Вход администратора'],
    'ადმინისტრატორი':['Administrator','Администратор'],
    'მომხმარებლები':['Users','Пользователи'],
    'ბოლო თამაშები':['Recent games','Последние игры'],
    'ბოლო აქტივობების დინამიკა':['Recent activity','Последняя активность'],
    'ფინანსური მიმოხილვა · AUC (DEMO)':['Financial overview · AUC (DEMO)','Финансовый обзор · AUC (ДЕМО)'],
    'მონაცემები იტვირთება…':['Loading data…','Загрузка данных…'],
    'იტვირთება…':['Loading…','Загрузка…'],
    'აქტივობის ტიპის ფილტრი':['Activity type filter','Фильтр типа активности'],
    'ყველა მოვლენა':['All events','Все события'],
    'თამაშები — ფსონები და მოგებები':['Games — stakes and wins','Игры — ставки и выигрыши'],
    'დეპოზიტები':['Deposits','Депозиты'],
    'მისასალმებელი საჩუქრები':['Welcome gifts','Приветственные бонусы'],
    'გატანის მოთხოვნები':['Withdrawal requests','Заявки на вывод'],
    'მომხმარებლის ძებნა':['Search users','Поиск пользователей'],
    'ტრანზაქციის შემოწმება':['Check transaction','Проверить транзакцию'],
    'სახაზინო ტრანზაქციის შემოწმება':['Check treasury transaction','Проверить казначейскую транзакцию'],
    'მოლოდინში':['Pending','В ожидании'],
    'დამტკიცებული':['Approved','Одобрено'],
    'უარყოფილი':['Rejected','Отклонено'],
    'გატანის მოთხოვნა':['Withdrawal request','Заявка на вывод'],
    'თამაშის ფსონი':['Game stake','Игровая ставка'],
    'AUC დაიხარჯა':['AUC spent','Потрачено AUC'],
    'თამაშის მოგება':['Game win','Выигрыш в игре'],
    'მოთამაშემ მოიგო AUC':['Player won AUC','Игрок выиграл AUC'],
    'მისასალმებელი საჩუქარი':['Welcome gift','Приветственный бонус'],
    'ერთჯერადი ბონუსი · გასატანი არ არის':['One-time bonus · not withdrawable','Разовый бонус · не подлежит выводу'],
    'სატესტო დეპოზიტი':['Test deposit','Тестовый депозит'],
    'სატესტო AUC':['Test AUC','Тестовые AUC'],
    'სხვა მოვლენა':['Other event','Другое событие'],
    'სისტემური ჩანაწერი':['System record','Системная запись'],
    'ნაჩვენებია':['Showing','Показано'],
    'ჩანაწერი · უახლესი ზემოთ':['records · newest first','записей · сначала новые'],
    'თარიღი':['Date','Дата'],
    'მოვლენა':['Event','Событие'],
    'მომხმარებელი':['User','Пользователь'],
    'დრო':['Time','Время'],
    'თამაში':['Game','Игра'],
    'ფსონი':['Stake','Ставка'],
    'მოგება':['Win','Выигрыш'],
    'სტატუსი':['Status','Статус'],
    'სულ მოთამაშეები':['Total players','Всего игроков'],
    'აქტიური · ბოლო 30 დღე':['Active · last 30 days','Активные · за 30 дней'],
    'დეპოზიტები · AUC (DEMO)':['Deposits · AUC (DEMO)','Депозиты · AUC (ДЕМО)'],
    'თამაშების ფსონები · DEMO':['Game stakes · DEMO','Игровые ставки · ДЕМО'],
    'მოთამაშეთა მოგებები · DEMO':['Player winnings · DEMO','Выигрыши игроков · ДЕМО'],
    'სახლის წმინდა შედეგი · DEMO':['House net result · DEMO','Чистый результат казино · ДЕМО'],
    'გატანის მოლოდინში':['Pending withdrawals','Ожидают вывода'],
    'თამაშის მოძრაობები':['Game transactions','Игровые операции'],
    'მონაცემები ვერ ჩაიტვირთა.':['Data could not be loaded.','Не удалось загрузить данные.'],
    'მომხმარებლები ვერ მოიძებნა.':['No users found.','Пользователи не найдены.'],
    'თამაშების ჩანაწერები ჯერ არ არის.':['No game records yet.','Записей об играх пока нет.'],
    'შერჩეული ფილტრით ჩანაწერი ვერ მოიძებნა.':['No records match the selected filter.','По выбранному фильтру записей не найдено.'],
    'შეიყვანე ახალი პაროლი.':['Enter a new password.','Введите новый пароль.'],
    'პაროლი მინიმუმ 8 სიმბოლოს უნდა შეიცავდეს.':['Password must contain at least 8 characters.','Пароль должен содержать не менее 8 символов.'],
    'პაროლები ერთმანეთს არ ემთხვევა.':['Passwords do not match.','Пароли не совпадают.'],
    'პაროლი წარმატებით განახლდა. ახლა შედი ადმინისტრატორის ახალი პაროლით.':['Password updated. Sign in with the new administrator password.','Пароль успешно обновлён. Войдите с новым паролем администратора.'],
    'ამ ანგარიშს ადმინისტრატორის უფლება არ აქვს.':['This account does not have administrator access.','У этой учётной записи нет прав администратора.'],
    'უცნობი შეცდომა':['Unknown error','Неизвестная ошибка'],
    'შენახული საფულის სანახავად შედი AUREON ანგარიშში.':['Sign in to your AUREON account to view the saved wallet.','Войдите в аккаунт AUREON, чтобы посмотреть сохранённый кошелёк.'],
    'სერვერთან კავშირი ვერ შეიქმნა.':['Could not connect to the server.','Не удалось подключиться к серверу.'],
    'სერვერული მოთხოვნა ვერ შესრულდა.':['Server request failed.','Не удалось выполнить запрос сервера.'],
    'სერვერმა მოთხოვნა არ დაადასტურა.':['The server did not confirm the request.','Сервер не подтвердил запрос.'],
    'სერვერთან კავშირი ვერ შეიქმნა':['Could not connect to the server','Не удалось подключиться к серверу'],
    'სერვერთან კავშირი ვერ შედგა.':['Could not connect to the server.','Не удалось подключиться к серверу.'],
    'სერვერული დატრიალება ვერ შესრულდა.':['Server spin failed.','Не удалось выполнить вращение на сервере.'],
    'AUREON სერვერთან კავშირი ვერ შედგა.':['Could not connect to AUREON server.','Не удалось подключиться к серверу AUREON.'],
    'AUREON კავშირი ვერ ჩაიტვირთა.':['AUREON connection could not be loaded.','Не удалось загрузить подключение AUREON.'],
    'კონფიგურაცია ვერ ჩაიტვირთა':['Configuration could not be loaded','Не удалось загрузить конфигурацию'],
    'ჯეკპოტი!':['Jackpot!','Джекпот!'],
    'ეს პირამიდა ცარიელია...':['This pyramid is empty…','Эта пирамида пуста…'],
    'ხმა':['Sound','Звук'],
    'ჩუმი':['Mute','Без звука'],
    'გაჩერება':['Stop','Стоп']
  };
  const attrMap={
    'თამაშის ძებნა…':['Search games…','Поиск игр…'],
    'თამაშის ძებნა':['Search games','Поиск игр'],
    'მენიუს გახსნა':['Open menu','Открыть меню'],
    'მენიუს დახურვა':['Close menu','Закрыть меню'],
    'აირჩიე პირველი სკივრი':['Choose the first chest','Выберите первый сундук'],
    'აირჩიე მეორე სკივრი':['Choose the second chest','Выберите второй сундук'],
    'აირჩიე მესამე სკივრი':['Choose the third chest','Выберите третий сундук']
  };
  function get(){try{const v=localStorage.getItem(KEY);return supported.includes(v)?v:'ka';}catch(_){return 'ka';}}
  function set(lang){const v=supported.includes(lang)?lang:'ka';try{localStorage.setItem(KEY,v);}catch(_){}document.documentElement.lang=v;apply();window.dispatchEvent(new CustomEvent('aureon:languagechange',{detail:v}));return v;}
  function cycle(){return set(supported[(supported.indexOf(get())+1)%supported.length]);}
  const reverseWords=new Map();Object.entries(words).forEach(([ka,pair])=>{reverseWords.set(ka,ka);pair.forEach(v=>reverseWords.set(v,ka));});
  const reverseAttrs=new Map();Object.entries(attrMap).forEach(([ka,pair])=>{reverseAttrs.set(ka,ka);pair.forEach(v=>reverseAttrs.set(v,ka));});
  function translateTextNode(node,lang){
    const raw=node.nodeValue,trim=raw.trim();if(!trim)return;
    const source=reverseWords.get(trim);if(!source)return;
    const pair=words[source];const translated=lang==='ka'?source:pair[lang==='ru'?1:0];
    if(translated!==trim)node.nodeValue=raw.replace(trim,translated);
  }
  function apply(root=document){
    const lang=get();
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{
      acceptNode(node){const p=node.parentElement;if(!p||/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|OPTION)$/i.test(p.tagName))return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT;}
    });
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);nodes.forEach(n=>translateTextNode(n,lang));
    root.querySelectorAll?.('[placeholder],[aria-label],[title]').forEach(el=>{
      for(const a of ['placeholder','aria-label','title']){const v=el.getAttribute(a);if(v&&reverseAttrs.has(v)){const source=reverseAttrs.get(v),pair=attrMap[source];el.setAttribute(a,lang==='ka'?source:pair[lang==='ru'?1:0]);}}
    });
    const selector=document.getElementById('aureonGlobalLanguage');
    if(selector&&selector.value!==lang)selector.value=lang;
    const old=document.getElementById('langBtn');if(old){old.textContent=lang==='ka'?'EN / RU':lang==='en'?'РУ / ქარ':'ქარ / EN';}
  }
  function install(){
    if(!document.getElementById('aureonGlobalLanguage')){
      const select=document.createElement('select');select.id='aureonGlobalLanguage';select.className='aureon-language-switch';
      select.setAttribute('aria-label','Language');
      select.innerHTML='<option value="ka">🇬🇪 ქართული</option><option value="en">🇬🇧 English</option><option value="ru">🇷🇺 Русский</option>';
      select.value=get();select.addEventListener('change',()=>set(select.value));
      const actions=document.querySelector('.top-actions');
      if(actions)actions.insertBefore(select,actions.firstChild);
      else {select.classList.add('floating');document.body.appendChild(select);}
      const style=document.createElement('style');style.textContent='.aureon-language-switch{border:1px solid #9b7b46;border-radius:9px;background:#111c2c;color:#f4e5bd;padding:8px 9px;font:700 11px system-ui;max-width:148px;min-width:112px;cursor:pointer}.aureon-language-switch.floating{position:fixed;z-index:9999;top:12px;right:62px;box-shadow:0 4px 18px #0008}@media(max-width:520px){.aureon-language-switch{max-width:122px;min-width:100px;padding:7px 5px;font-size:10px}}';
      document.head.appendChild(style);
    }
    const old=document.getElementById('langBtn');
    if(old&&!old.dataset.i18nBound){old.dataset.i18nBound='1';old.addEventListener('click',e=>{e.preventDefault();cycle();});}
    apply();
    const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='characterData')translateTextNode(record.target,get());else if(record.addedNodes?.length)for(const n of record.addedNodes){if(n.nodeType===Node.TEXT_NODE)translateTextNode(n,get());else if(n.nodeType===Node.ELEMENT_NODE)apply(n);}}});
    observer.observe(document.body,{subtree:true,childList:true,characterData:true});
  }
  window.AureonI18n={get,set,cycle,apply};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();