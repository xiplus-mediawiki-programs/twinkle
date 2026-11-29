// <nowiki>


(function() {


/*
 ****************************************
 *** twinkleclose.js: Request-closing module
 ****************************************
 * Mode of invocation:     Links after section heading
 * Active on:              AfD dated archive pages, RFPP, VIP
 * Config directives in:   TwinkleConfig
 */

var conv = require('ext.gadget.HanAssist').conv;

Twinkle.close = function twinkleclose() {
	var pageName = mw.config.get('wgPageName');
	var addLinks;
	if (/^Wikipedia:(頁面|檔案)存廢討論\/記錄\/\d+\/\d+\/\d+$/.test(pageName)) {
		addLinks = Twinkle.getPref('XfdClose') !== 'hide' && Twinkle.close.addLinks.xfd;
	} else if (pageName === 'Wikipedia:请求保护页面') {
		addLinks = Twinkle.getPref('RfppClose') !== 'hide' && Twinkle.close.addLinks.rfpp;
	} else if (pageName === 'Wikipedia:当前的破坏') {
		addLinks = Twinkle.getPref('VipClose') !== 'hide' && Twinkle.close.addLinks.vip;
	}
	if (!addLinks) {
		return;
	}

	mw.hook('wikipage.content').add(function(item) {
		if (item.attr('id') === 'mw-content-text') {
			addLinks();
		}
	});
};

Twinkle.close.getSectionId = function twinklecloseGetSectionId(heading) {
	var href = $(heading).find('.mw-editsection a[href*="section="]').first().attr('href');
	var section = href && mw.util.getParamValue('section', href);
	return /^\d+$/.test(section || '') ? Number(section) : null;
};

Twinkle.close.addCloseLink = function twinklecloseAddCloseLink(heading, section, text, onClick) {
	var node = heading.getElementsByClassName('mw-editsection')[0];
	if (!node) {
		return null;
	}
	var link = document.createElement('a');
	link.className = 'twinkle-close-button ';
	link.href = '#';
	link.setAttribute('data-section', section);
	link.innerText = text;
	$(link).on('click', function() {
		onClick();
		return false;
	});
	node.insertBefore(link, node.childNodes[1]);
	return link;
};

Twinkle.close.disableLink = function twinklecloseDisableLink(pageobj) {
	var params = pageobj.getCallbackParameters();
	$('a.twinkle-close-button[data-section="' + params.section + '"]').addClass('twinkle-close-button-disabled');
	if (params.parentSection > 0) {
		var $childLinks = $('a.twinkle-close-button[data-parent-section="' + params.parentSection + '"]');
		if ($childLinks.length && $childLinks.filter('.twinkle-close-button-disabled').length === $childLinks.length) {
			$('a.twinkle-close-button[data-section="' + params.parentSection + '"]').addClass('twinkle-close-button-disabled');
		}
	}
};

Twinkle.close.addLinks = {
	xfd: function() {
		var parseLinkTitle = function($link) {
			var href = $link.attr('href');
			if (!href || $link.hasClass('external') || $link.hasClass('extiw')) {
				return null;
			}
			var m = href.indexOf('redlink=1') !== -1 ? href.match(/^\/[^/].*[?&]title=([^&]+)/) : href.match(/^\/wiki\/([^?]+)/);
			if (!m) {
				return null;
			}
			try {
				var title = decodeURIComponent(m[1]).replace(/_/g, ' ');
				return mw.Title.newFromText(title) ? title : null;
			} catch (e) { // malformed percent-encoding
				return null;
			}
		};

		var prevH2Section = -1;
		var childSections = {};
		var h2Ordinal = -1;
		var hasLinkedChild = {};
		// the whole heading is one link, i.e. a single page nomination, never a batch
		var isPureLink = function(heading) {
			var $h2 = $(heading).find('h2');
			var $a = $h2.find('a');
			return $a.length === 1 && $a.text().trim() === $h2.text().trim();
		};
		var headings = '.mw-heading.mw-heading1, .mw-heading.mw-heading2, .mw-heading.mw-heading3, ' +
		'.mw-heading.mw-heading4, .mw-heading.mw-heading5, .mw-heading.mw-heading6';
		$(headings, '#bodyContent').each(function(index, current) {
			var sectionNum = index + 1;
			current.setAttribute('data-section', sectionNum);
			if ($(current).hasClass('mw-heading2')) {
				prevH2Section = sectionNum;
				h2Ordinal++;
				childSections[sectionNum] = [];
			} else if (prevH2Section !== -1) {
				current.setAttribute('data-parent-section', prevH2Section);
				if ($(current).hasClass('mw-heading3')) {
					var $links = $(current).find('h3 a');
					var $h2Heading = $('.mw-heading2[data-section="' + prevH2Section + '"]');
					if ($links.length) {
						hasLinkedChild[prevH2Section] = true;
					}
					var childTitle = $links.length === 1 ? parseLinkTitle($links) : null;
					if (childTitle && !isPureLink($h2Heading[0])) {
						if (childSections[prevH2Section].length === 0) {
							$h2Heading.attr('data-batch-section', '1');
						}
						childSections[prevH2Section].push({
							element: current,
							title: childTitle,
							section: sectionNum,
							batchOrdinal: h2Ordinal
						});
					}
				}
			}
		});

		var selector = ':has(a:only-of-type)';
		var titles = $('#bodyContent').find('.mw-heading2[data-batch-section="1"], .mw-heading2' + selector + ', .mw-heading3' + selector);

		titles.each(function(key, current) {
			if ($(current).nextUntil(headings, '.talkend').length > 0) {
				return;
			}
			var section = current.getAttribute('data-section');
			var isBatchSection = current.hasAttribute('data-batch-section');
			var childSection = isBatchSection ? childSections[section] : null;
			if (isBatchSection &&
				childSection.filter(function(child) {
					return $(child.element).nextUntil('.mw-heading', '.talkend').length === 0;
				}).length === 0) {
				return;
			}
			// never treat the link in a batch-like h2 as the page under discussion
			if (!isBatchSection && $(current).hasClass('mw-heading2') &&
				($(current).next('.mw-heading3').length || $(current).next('p').next('.mw-heading3').length ||
				(hasLinkedChild[section] && !isPureLink(current)))) {
				return;
			}
			var $pageLink = $(current).find('h2 a, h3 a');
			var title, sectionId, pagenotexist;
			if (isBatchSection) {
				var $h2 = $(current).find('h2');
				title = $h2.text().trim();
				sectionId = $h2.attr('id');
				pagenotexist = false;
			} else {
				title = parseLinkTitle($pageLink);
				if (title === null) {
					return;
				}
				pagenotexist = $pageLink.hasClass('new');
			}
			var parentSection = current.getAttribute('data-parent-section') || -1;

			var delLink = Twinkle.close.addCloseLink(current, section, conv({ hans: '关闭讨论', hant: '關閉討論' }), function() {
				Twinkle.close.callback.xfd(title, section, parentSection, pagenotexist, childSection, sectionId);
			});
			if (delLink) {
				delLink.setAttribute('data-parent-section', parentSection);
			}
		});
	},

	rfpp: function() {
		$('#bodyContent').find('.mw-heading3').each(function(key, current) {
			var title = $(current).find('h3').first().text();
			var sectionid = Twinkle.close.getSectionId(current);
			if (sectionid === null) {
				return;
			}
			Twinkle.close.addCloseLink(current, sectionid, conv({ hans: '关闭', hant: '關閉' }), function() {
				Twinkle.close.callback.rfpp(title, sectionid);
			});
		});
	},

	vip: function() {
		$('#bodyContent').find('.mw-heading2').each(function(key, current) {
			var title = $(current).find('h2').first().text();
			var sectionid = Twinkle.close.getSectionId(current);
			if (sectionid === null) {
				return;
			}
			Twinkle.close.addCloseLink(current, sectionid, conv({ hans: '关闭', hant: '關閉' }), function() {
				Twinkle.close.callback.vip(title, sectionid);
			});
		});
	}
};

var date = new Morebits.Date();

Twinkle.close.codes = {
	// Keep this synchronized with {{delh}}
	xfd: [{
		key: conv({ hans: '请求无效', hant: '請求無效' }),
		value: {
			ir: {
				label: conv({ hans: '请求无效', hant: '請求無效' }),
				action: 'keep'
			},
			rep: {
				label: conv({ hans: '重复提出，无效', hant: '重複提出，無效' }),
				action: 'keep'
			},
			commons: {
				label: conv({ hans: '应在维基共享资源提请', hant: '應在維基共享資源提請' }),
				action: 'keep'
			},
			ne: {
				label: conv({ hans: '目标页面或文件不存在，无效', hant: '目標頁面或檔案不存在，無效' }),
				action: 'keep'
			},
			nq: {
				label: conv({ hans: '提删者未获取提删资格，无效', hant: '提刪者未取得提刪資格，無效' }),
				action: 'keep'
			}
		}
	},
	{
		key: '保留',
		value: {
			k: {
				label: '保留',
				action: 'keep',
				adminonly: true
			},
			sk: {
				label: '快速保留',
				action: 'keep'
			},
			tk: {
				label: conv({ hans: '暂时保留，改挂维护模板（收录标准等）', hant: '暫時保留，改掛維護模板（收錄標準等）' }),
				value: conv({ hans: '暂时保留', hant: '暫時保留' }),
				action: 'keep'
			},
			rr: {
				label: conv({ hans: '请求理由消失', hant: '請求理由消失' }),
				action: 'keep',
				selected: Twinkle.getPref('XfdClose') === 'nonadminonly'
			},
			dan: {
				label: conv({ hans: '删后重建', hant: '刪後重建' }),
				action: 'keep',
				adminonly: true
			}
		}
	},
	{
		key: conv({ hans: '删除', hant: '刪除' }),
		value: {
			d: {
				label: conv({ hans: '删除', hant: '刪除' }),
				action: 'del',
				adminonly: true,
				selected: Twinkle.getPref('XfdClose') === 'all'
			},
			ic: {
				label: conv({ hans: '图像因侵权被删', hant: '圖像因侵權被刪' }),
				action: 'del',
				adminonly: true
			}
		}
	},
	{
		key: conv({ hans: '快速删除', hant: '快速刪除' }),
		value: {
			sd: {
				label: conv({ hans: '快速删除', hant: '快速刪除' }),
				action: 'del'
			},
			lssd: {
				label: conv({ hans: '无来源或著作权信息，快速删除', hant: '無來源或版權資訊，快速刪除' }),
				action: 'del'
			},
			svg: {
				label: conv({ hans: '已改用SVG图形，快速删除', hant: '已改用SVG圖形，快速刪除' }),
				action: 'del'
			},
			nowcommons: {
				label: conv({ hans: '维基共享资源已提供，快速删除', hant: '維基共享資源已提供，快速刪除' }),
				action: 'del'
			},
			drep: {
				label: conv({ hans: '多次被删除，条目锁定', hant: '多次被刪除，條目鎖定' }),
				action: 'del',
				adminonly: true
			}
		}
	},
	{
		key: conv({ hans: '转移至其他维基计划', hant: '轉移至其他維基計劃' }),
		value: {
			twc: {
				label: conv({ hans: '转移至维基共享资源', hant: '轉移至維基共享資源' }),
				action: 'noop',
				adminonly: true
			},
			twn: {
				label: conv({ hans: '转移至维基新闻', hant: '轉移至維基新聞' }),
				action: 'noop',
				adminonly: true
			},
			tws: {
				label: conv({ hans: '转移至维基文库', hant: '轉移至維基文庫' }),
				action: 'noop',
				adminonly: true
			},
			twb: {
				label: conv({ hans: '转移至维基教科书', hant: '轉移至維基教科書' }),
				action: 'noop',
				adminonly: true
			},
			twq: {
				label: conv({ hans: '转移至维基语录', hant: '轉移至維基語錄' }),
				action: 'noop',
				adminonly: true
			},
			twt: {
				label: conv({ hans: '转移至维基词典', hant: '轉移至維基詞典' }),
				action: 'noop',
				adminonly: true
			},
			twv: {
				label: conv({ hans: '转移至维基学院', hant: '轉移至維基學院' }),
				action: 'noop',
				adminonly: true
			},
			twvoy: {
				label: conv({ hans: '转移至维基导游', hant: '轉移至維基導遊' }),
				action: 'noop',
				adminonly: true
			},
			two: {
				label: conv({ hans: '转移至其他维基计划', hant: '轉移至其他維基計劃' }),
				action: 'noop',
				adminonly: true
			}
		}
	},
	{
		key: conv({ hans: '其他处理方法', hant: '其他處理方法' }),
		value: {
			relist: {
				label: conv({ hans: '重新提交讨论', hant: '重新提交討論' }),
				action: 'noop',
				disabled: mw.config.get('wgPageName') === 'Wikipedia:頁面存廢討論/記錄/' + date.format('YYYY/MM/DD', 'utc'),
				hidden: !/^Wikipedia:頁面存廢討論\/記錄\//.test(mw.config.get('wgPageName'))
			},
			c: {
				label: conv({ hans: '转交侵权', hant: '轉交侵權' }),
				action: 'noop'
			},
			m2ifd: {
				label: conv({ hans: '转送文件存废讨论', hant: '轉送檔案存廢討論' }),
				action: 'noop'
			},
			r: {
				label: '重定向',
				action: 'keep',
				adminonly: true
			},
			cr: {
				label: conv({ hans: '分类重定向', hant: '分類重定向' }),
				action: 'keep',
				adminonly: true
			},
			m: {
				label: conv({ hans: '移动', hant: '移動' }),
				action: 'keep',
				adminonly: true
			},
			merge: {
				label: conv({ hans: '并入', hant: '併入' }),
				action: 'keep',
				adminonly: true
			},
			mergeapproved: {
				label: conv({ hans: '允许并入', hant: '允許併入' }),
				action: 'keep',
				adminonly: true
			},
			nc: {
				label: conv({ hans: '无共识暂时保留', hant: '無共識暫時保留' }),
				value: conv({ hans: '无共识', hant: '無共識' }),
				action: 'keep'
			}
		}
	}
	],
	// {{RFPP}}, as both bot and Twinkle itself will handle the closing of requests
	// not providing all the done options including marking as done by other sysop, same for VIP
	rfpp: [{
		key: conv({ hans: '拒绝', hant: '拒絕' }),
		value: {
			pf: {
				label: conv({ hans: '拒绝，暂时不需要改变目前的保护等级', hant: '拒絕，暫時不需要改變目前的保護等級' })
			},
			nea: {
				label: conv({ hans: '拒绝，近期没有足够的扰乱性行为使该页被保护', hant: '拒絕，近期沒有足夠的擾亂性行為使該頁被保護' })
			},
			co: {
				label: conv({ hans: '拒绝，此请求保护可能会额外影响一些正在改善此页的用户', hant: '拒絕，此請求保護可能會額外影響一些正在改善此頁的使用者' })
			},
			aiv: {
				label: conv({ hans: '拒绝，请恰当地警告用户，如继续请将用户报告至当前的破坏', hant: '拒絕，請恰當地警告使用者，如繼續請將使用者回報至當前的破壞' })
			},
			np: {
				label: conv({ hans: '拒绝，不会做出预见性的保护', hant: '拒絕，不會做出預見性的保護' })
			},
			nhr: {
				label: conv({ hans: '拒绝，模板未有足够的使用量以使其成为高风险模板', hant: '拒絕，模板未有足夠的使用量以使其成為高風險模板' })
			},
			dr: {
				label: conv({ hans: '拒绝，内容争议。请使用条目的讨论页或以其他形式解决争论', hant: '拒絕，內容爭議。請使用條目的討論頁或以其他形式解決爭論' })
			},
			ut: {
				label: conv({ hans: '拒绝，除非遇到了严重或持续的破坏，否则用户讨论页不会被保护', hant: '拒絕，除非遇到了嚴重或持續的破壞，否則使用者討論頁不會被保護' })
			},
			bot: {
				label: conv({ hans: '拒绝，实际情况可能并非如此（仅用于拒绝机器人的过度提报）', hant: '拒絕，實際情況可能並非如此（僅用於拒絕機器人的過度提報）' })
			}
		}
	},
	{
		key: conv({ hans: '解除保护', hant: '解除保護' }),
		value: {
			au: {
				label: conv({ hans: '已解除保护', hant: '已解除保護' })
			},
			nu: {
				label: conv({ hans: '未解除保护', hant: '未解除保護' })
			},
			cr: {
				label: conv({ hans: '未解除保护，请在草稿页创建条目有可靠来源的版本，完成后请重新提交请求或寻求管理员帮助', hant: '未解除保護，請在草稿頁建立條目有可靠來源的版本，完成後請重新提交請求或尋求管理員協助' })
			},
			er: {
				label: conv({ hans: '未解除保护，请在编辑请求以请求对受保护页面进行特定的更改', hant: '未解除保護，請在編輯請求以請求對受保護頁面進行特定的更改' })
			}
		}
	},
	{
		key: conv({ hans: '其他处理方法', hant: '其他處理方法' }),
		value: {
			ch: {
				label: conv({ hans: '正在检查以确定是否需要保护', hant: '正在檢查以確定是否需要保護' })
			},
			no: {
				label: conv({ hans: '未完成', hant: '未完成' })
			},
			b: {
				label: conv({ hans: '用户已被封禁', hant: '使用者已被封鎖' })
			},
			tb: {
				label: conv({ hans: '用户已被重新封禁，并禁止其编辑自己的讨论页', hant: '使用者已被重新封鎖，並禁止其編輯自己的討論頁' })
			},
			ap: {
				label: conv({ hans: '已保护', hant: '已保護' })
			},
			q: {
				label: conv({ hans: '问题', hant: '問題' })
			},
			n: {
				label: conv({ hans: '备注', hant: '備註' })
			},
			w: {
				label: conv({ hans: '请求者取消', hant: '請求者取消' })
			},
			ew: {
				label: conv({ hans: '考虑举报3RR，这可能是一两个用户间的编辑战', hant: '考慮回報3RR，這可能是一兩個使用者間的編輯戰' })
			}
		}
	}],
	// {{VIP}}
	vip: [{
		key: conv({ hans: '拒绝', hant: '拒絕' }),
		value: {
			dc: {
				label: conv({ hans: '拒绝', hant: '拒絕' })
			},
			nv: {
				label: conv({ hans: '编辑并非破坏。请确保其最近编辑构成破坏后再重新提报', hant: '編輯並非破壞。請確保其最近編輯構成破壞後再重新提報' })
			},
			b: {
				label: conv({ hans: '拒绝，实际情况可能并非如此（机器人）', hant: '拒絕，實際情況可能並非如此（機器人）' })
			},
			fp: {
				label: conv({ hans: '错误提报，编辑并非破坏（机器人）', hant: '錯誤提報，編輯並非破壞（機器人）' })
			},
			c: {
				label: conv({ hans: '编辑争议。请考虑解决争议，或提报至EWIP', hant: '編輯爭議。請考慮解決爭議，或提報至EWIP' })
			},
			np: {
				label: conv({ hans: '封禁乃用以预防破坏而非惩罚', hant: '封鎖乃用以預防破壞而非懲罰' })
			},
			s: {
				label: conv({ hans: '疑似共享IP，由多人共用', hant: '疑似共享IP，由多人共用' })
			},
			in: {
				label: conv({ hans: '注意：IP位址不适合实施永久封禁，请参阅封禁方针', hant: '注意：IP位址不適合實施永久封鎖，請參閱封鎖方針' })
			}
		}
	},
	{
		key: '警告',
		value: {
			w: {
				label: conv({ hans: '用户已被警告', hant: '使用者已被警告' })
			},
			i: {
				label: conv({ hans: '近期编辑不足以用于判断是否封禁用户', hant: '近期編輯不足以用於判斷是否封鎖使用者' })
			},
			f: {
				label: conv({ hans: '最后警告后无编辑。如用户继续进行破坏，请回报', hant: '最後警告後無編輯。如使用者繼續進行破壞，請回報' })
			},
			nesw: {
				label: conv({ hans: '警告后无编辑。如用户在获充分警告后继续进行破坏，请回报', hant: '警告後無編輯。如使用者在獲充分警告後繼續進行破壞，請回報' })
			},
			onlywarn: {
				label: conv({ hans: '最近警告不当，4im层级仅适用于严重破坏', hant: '最近警告不當，4im層級僅適用於嚴重破壞' })
			},
			ns: {
				label: conv({ hans: '未获充分警告。如用户已获充分警告并继续进行破坏，请回报', hant: '未獲充分警告。如使用者已獲充分警告並繼續進行破壞，請回報' })
			}
		}
	},
	{
		key: '其他程序',
		value: {
			ew: {
				label: conv({ hans: '此页仅处理破坏，请转此处提报编辑战', hant: '此頁僅處理破壞，請轉此處提報編輯戰' })
			},
			a: {
				label: conv({ hans: '此页仅处理破坏，请转此处提报争议', hant: '此頁僅處理破壞，請轉此處提報爭議' })
			},
			u: {
				label: conv({ hans: '此页仅处理破坏，请转此处提报不当用户名', hant: '此頁僅處理破壞，請轉此處提報不當使用者名稱' })
			},
			r: {
				label: conv({ hans: '此页仅处理破坏，请转此处提报保护页面', hant: '此頁僅處理破壞，請轉此處提報保護頁面' })
			},
			sp: {
				label: conv({ hans: '此页仅处理破坏，请转此处提报用户核查', hant: '此頁僅處理破壞，請轉此處提報使用者核查' })
			}
		}
	},
	{
		key: conv({ hans: '陈旧报告', hant: '陳舊報告' }),
		value: {
			e: {
				label: conv({ hans: '陈旧报告，用户已停止编辑/用户近期已没有编辑X', hant: '陳舊報告，使用者已停止編輯/使用者近期已沒有編輯X' }),
				value: conv({ hans: '陈旧报告', hant: '陳舊報告' }),
				paramLabel: conv({ hans: '近期未编辑的页面（可选）：', hant: '近期未編輯的頁面（可選）：' })
			},
			sn: {
				label: conv({ hans: '报告即时但现已陈旧，用户最后破坏距今已有X。如用户再次进行破坏，请回报', hant: '報告即時但現已陳舊，使用者最後破壞距今已有X。如使用者再次進行破壞，請回報' }),
				value: conv({ hans: '报告即时但现已陈旧', hant: '報告即時但現已陳舊' }),
				paramLabel: conv({ hans: '距最后破坏时间（可选）：', hant: '距最後破壞時間（可選）：' })
			},
			ow: {
				label: conv({ hans: '陈旧警告，最近警告于Y以前发出', hant: '陳舊警告，最近警告於Y以前發出' }),
				value: conv({ hans: '陈旧警告', hant: '陳舊警告' }),
				paramLabel: conv({ hans: '距最近警告时间（可选）：', hant: '距最近警告時間（可選）：' })
			}
		}
	},
	{
		key: conv({ hans: '其他处理方法', hant: '其他處理方法' }),
		value: {
			chk: {
				label: conv({ hans: '检查中', hant: '檢查中' })
			},
			m: {
				label: conv({ hans: '将关注此用户', hant: '將關注此使用者' })
			},
			p: {
				label: conv({ hans: '已保护页面', hant: '已保護頁面' })
			},
			d: {
				label: conv({ hans: '已删除页面', hant: '已刪除頁面' })
			},
			n: {
				label: conv({ hans: '注意', hant: '注意' })
			},
			q: {
				label: conv({ hans: '问题', hant: '問題' })
			}
		}
	}]
};

Twinkle.close.verifySection = function twinklecloseVerifySection(pageobj, onMatch) {
	var params = pageobj.getCallbackParameters();
	var origRevId = mw.config.get('wgRevisionId');
	if (origRevId && Number(pageobj.getCurrentID()) === Number(origRevId)) {
		onMatch();
		return;
	}
	var statelem = pageobj.getStatusElement();
	var loadedText = pageobj.getPageText().trim();
	var loadedHeading = loadedText.split('\n')[0].trim();
	if (!origRevId || !loadedHeading) {
		statelem.error(conv({ hans: '页面已变更，请刷新。', hant: '頁面已變更，請重新整理' }));
		return;
	}
	var query = {
		action: 'query',
		prop: 'revisions',
		revids: origRevId,
		rvprop: 'content',
		rvslots: 'main',
		rvsection: params.section,
		format: 'json'
	};
	var api = new Morebits.wiki.Api(conv({ hans: '检查变更…', hant: '檢查變更…' }), query, function(apiobj) {
		var pages = apiobj.getResponse().query && apiobj.getResponse().query.pages;
		var rev = pages && pages[0] && pages[0].revisions && pages[0].revisions[0];
		var origText = rev && rev.slots && rev.slots.main && rev.slots.main.content;
		var origHeading = origText ? origText.trim().split('\n')[0].trim() : null;
		var origVandal = origText && origText.match(/\{\{\s*vandal\s*\|[^}]+\}\}/i);
		var loadedVandal = loadedText.match(/\{\{\s*vandal\s*\|[^}]+\}\}/i);
		if (!origHeading || origHeading !== loadedHeading || (origVandal && (!loadedVandal || origVandal[0] !== loadedVandal[0]))) {
			statelem.error(conv({ hans: '页面已变更，请刷新', hant: '頁面已變更，請重新整理' }));
			return;
		}
		onMatch();
	}, statelem);
	api.post();
};

Twinkle.close.callback = {};

Twinkle.close.callback.rfpp = function twinklecloseCallbackRfpp(title, section) {
	var Window = new Morebits.SimpleWindow(650, 350);
	Window.setTitle(conv({ hans: '关闭请求', hant: '關閉請求' }) + ' · ' + title);
	Window.setScriptName('Twinkle');
	Window.addFooterLink(conv({ hans: '保护方针', hant: '保護方針' }), 'WP:PROT');
	Window.addFooterLink(conv({ hans: 'Twinkle帮助', hant: 'Twinkle說明' }), 'WP:TW/DOC#close');
	Window.addFooterLink(conv({ hans: '反馈意见', hant: '回報意見' }), 'WT:TW');

	var form = new Morebits.QuickForm(Twinkle.close.callback.rfpp.evaluate);

	form.append({
		type: 'select',
		label: conv({ hans: '处理：', hant: '處理：' }),
		name: 'sub_group'
	});

	form.append({
		type: 'input',
		name: 'remark',
		label: conv({ hans: '补充说明：', hant: '補充說明：' })
	});


	form.append({ type: 'submit' });

	var result = form.render();
	Window.setContent(result);
	Window.display();


	var sub_group = result.getElementsByTagName('select')[0];

	var resultData = {
		title: title,
		section: section
	};
	$(result).data('resultData', resultData);
	var createEntries = function(contents, container) {
		$.each(contents, function(itemKey, itemProperties) {
			var key = typeof itemKey === 'string' ? itemKey : itemProperties.value;

			var elem = new Morebits.QuickForm.Element({
				type: 'option',
				label: key + '：' + itemProperties.label,
				value: key
			});
			var elemRendered = container.appendChild(elem.render());
			$(elemRendered).data('messageData', itemProperties);
		});
	};

	Twinkle.close.codes.rfpp.forEach(function(group) {
		var optgroup = new Morebits.QuickForm.Element({
			type: 'optgroup',
			label: group.key
		});
		optgroup = optgroup.render();
		sub_group.appendChild(optgroup);
		// create the options
		createEntries(group.value, optgroup);
	});
};


Twinkle.close.callback.rfpp.evaluate = function twinklecloseCallbackRfppEvaluate(e) {
	var code = e.target.sub_group.value;
	var resultData = $(e.target).data('resultData');
	var messageData = $(e.target.sub_group).find('option[value="' + code + '"]').data('messageData');

	if (['q', 'n', 'no'].includes(code) && !e.target.remark.value) {
		alert(conv({ hans: '请填写补充说明', hant: '請填寫補充說明' }));
		return;
	}
	var params = {
		title: resultData.title,
		section: resultData.section,
		code: code,
		messageData: messageData,
		remark: e.target.remark.value
	};
	if (!Number.isInteger(params.section)) {
		alert(conv({ hans: '无法确定请求所在的章节，请刷新页面后重试。', hant: '無法確定請求所在的章節，請重新整理頁面後重試。' }));
		return;
	}
	Morebits.Status.init(e.target);
	var page = new Morebits.wiki.Page(mw.config.get('wgPageName'), conv({ hans: '关闭请求', hant: '關閉請求' }));
	page.setCallbackParameters(params);
	page.setPageSection(params.section);
	page.load(Twinkle.close.callbacks.rfpp);
	Morebits.SimpleWindow.setButtonsEnabled(false);
};

Twinkle.close.callback.vip = function twinklecloseCallbackVip(title, section) {
	var Window = new Morebits.SimpleWindow(600, 350);
	Window.setTitle(conv({ hans: '关闭请求', hant: '關閉請求' }) + ' · ' + title);
	Window.setScriptName('Twinkle');
	Window.addFooterLink(conv({ hans: '封禁方针', hant: '封鎖方針' }), 'WP:BLOCK');
	Window.addFooterLink(conv({ hans: 'Twinkle帮助', hant: 'Twinkle說明' }), 'WP:TW/DOC#close');
	Window.addFooterLink(conv({ hans: '反馈意见', hant: '回報意見' }), 'WT:TW');

	var form = new Morebits.QuickForm(Twinkle.close.callback.vip.evaluate);

	form.append({
		type: 'select',
		label: conv({ hans: '处理：', hant: '處理：' }),
		name: 'sub_group',
		event: function(e) {
			var messageData = $(e.target).find('option[value="' + e.target.value + '"]').data('messageData');
			if (messageData && messageData.paramLabel) {
				Morebits.QuickForm.setElementLabel(e.target.form.last_seen, messageData.paramLabel);
				Morebits.QuickForm.setElementVisibility(e.target.form.last_seen.parentNode, true);
			} else {
				Morebits.QuickForm.setElementVisibility(e.target.form.last_seen.parentNode, false);
				e.target.form.last_seen.value = '';
			}
		}
	});

	form.append({
		type: 'input',
		name: 'last_seen',
		label: conv({ hans: '距最后编辑时间（可选）：', hant: '距最後編輯時間（可選）：' })
	});

	form.append({
		type: 'input',
		name: 'remark',
		label: conv({ hans: '补充说明：', hant: '補充說明：' })
	});

	form.append({ type: 'submit' });

	var result = form.render();
	Window.setContent(result);
	Window.display();
	var sub_group = result.getElementsByTagName('select')[0];
	$(result).data('resultData', { title: title, section: section });
	Twinkle.close.codes.vip.forEach(function(group) {
		var optgroup = new Morebits.QuickForm.Element({
			type: 'optgroup',
			label: group.key
		}).render();
		sub_group.appendChild(optgroup);
		$.each(group.value, function(itemKey, itemProperties) {
			var key = typeof itemKey === 'string' ? itemKey : itemProperties.value;
			var elem = new Morebits.QuickForm.Element({
				type: 'option',
				label: key + '：' + itemProperties.label,
				value: key
			});
			var rendered = optgroup.appendChild(elem.render());
			$(rendered).data('messageData', itemProperties);
		});
	});
	var evt = document.createEvent('Event');
	evt.initEvent('change', true, true);
	result.sub_group.dispatchEvent(evt);
};

Twinkle.close.callback.vip.evaluate = function twinklecloseCallbackVipEvaluate(e) {
	var code = e.target.sub_group.value;
	var resultData = $(e.target).data('resultData');
	var messageData = $(e.target.sub_group).find('option[value="' + code + '"]').data('messageData');
	if (['q', 'n', 'dc'].includes(code) && !e.target.remark.value) {
		alert(conv({ hans: '请填写补充说明', hant: '請填寫補充說明' }));
		return;
	}
	var params = {
		title: resultData.title,
		section: resultData.section,
		code: code,
		messageData: messageData,
		last_seen: e.target.last_seen.value.trim(),
		remark: e.target.remark.value
	};
	if (!Number.isInteger(params.section)) {
		alert(conv({ hans: '无法确定请求所在的章节，请刷新页面后重试。', hant: '無法確定請求所在的章節，請重新整理頁面後重試。' }));
		return;
	}
	Morebits.Status.init(e.target);
	var page = new Morebits.wiki.Page(mw.config.get('wgPageName'), conv({ hans: '关闭请求', hant: '關閉請求' }));
	page.setCallbackParameters(params);
	page.setPageSection(params.section);
	page.load(Twinkle.close.callbacks.vip);
	Morebits.SimpleWindow.setButtonsEnabled(false);
};

Twinkle.close.callback.xfd = function twinklecloseCallbackXfd(title, section, parentSection, noop, childSections, sectionId) {
	var Window = new Morebits.SimpleWindow(410, 200);
	Window.setTitle(conv({ hans: '关闭存废讨论', hant: '關閉存廢討論' }) + ' \u00B7 ' + title);
	Window.setScriptName('Twinkle');
	Window.addFooterLink(conv({ hans: '存废讨论设置', hant: '存廢討論設定' }), 'WP:TW/PREF#close');
	Window.addFooterLink(conv({ hans: 'Twinkle帮助', hant: 'Twinkle說明' }), 'WP:TW/DOC#close');
	Window.addFooterLink(conv({ hans: '反馈意见', hant: '回報意見'}), 'WT:TW');

	var form = new Morebits.QuickForm(Twinkle.close.callback.xfd.evaluate);

	form.append({
		type: 'select',
		label: conv({ hans: '处理结果：', hant: '處理結果：' }),
		name: 'sub_group',
		event: Twinkle.close.callback.xfd.change_code
	});

	if (Morebits.userIsSysop) {
		form.append({
			type: 'input',
			name: 'sdreason',
			label: conv({ hans: '速删理由：', hant: '速刪理由：' }),
			tooltip: conv({ hans: '用于删除日志，使用{{delete}}的参数格式，例如 A1 或 A1|G1', hant: '用於刪除日誌，使用{{delete}}的參數格式，例如 A1 或 A1|G1' }),
			hidden: true
		});
	}

	form.append({
		type: 'input',
		name: 'remark',
		label: conv({ hans: '补充说明：', hant: '補充說明：' })
	});

	form.append({
		type: 'checkbox',
		list: [
			{
				label: conv({ hans: '只关闭讨论，不进行其他操作', hant: '只關閉討論，不進行其他操作' }),
				value: 'noop',
				name: 'noop',
				event: Twinkle.close.callback.xfd.change_operation,
				checked: noop
			}
		]
	});

	if (Morebits.userIsSysop) {
		// skip user talk pages
		if ((childSections && childSections.length > 0) || (new mw.Title(title).namespace % 2 === 0 && new mw.Title(title).namespace !== 2)) {
			form.append({
				type: 'checkbox',
				list: [
					{
						label: conv({ hans: '删除关联的讨论页', hant: '刪除關聯的討論頁' }),
						value: 'talkpage',
						name: 'talkpage',
						tooltip: conv({ hans: '删除时附带删除此页面的讨论页。', hant: '刪除時附帶刪除此頁面的討論頁。' }),
						checked: true,
						event: function(event) {
							event.stopPropagation();
						}
					}
				]
			});
		}
		form.append({
			type: 'checkbox',
			list: [
				{
					label: conv({ hans: '删除重定向页', hant: '刪除重新導向頁面' }),
					value: 'redirects',
					name: 'redirects',
					tooltip: conv({ hans: '删除到此页的重定向。', hant: '刪除到此頁的重新導向。' }),
					checked: true,
					event: function(event) {
						event.stopPropagation();
					}
				}
			]
		});
	}

	if (childSections && childSections.length > 0) {
		Window.setHeight(400);
		form.append({ type: 'header', label: conv({ hans: '待关闭页面', hant: '待關閉頁面' }) });
		form.append({
			type: 'button',
			label: conv({ hans: '全选', hant: '全選' }),
			event: function(e) {
				$(e.target.form).find('input[name="pages"]').prop('checked', true);
			}
		});
		form.append({
			type: 'button',
			label: conv({ hans: '全不选', hant: '全不選' }),
			event: function(e) {
				$(e.target.form).find('input[name="pages"]').prop('checked', false);
			}
		});
		form.append({
			type: 'checkbox',
			name: 'pages',
			shiftClickSupport: true,
			list: childSections
				.filter(function(child) { // only show unclosed sections
					var hasClosedDiscussion = $(child.element).nextUntil('.mw-heading', '.talkend').length > 0;
					var hasDisabledButton = $('a.twinkle-close-button[data-section="' + child.section + '"]').hasClass('twinkle-close-button-disabled');
					return !hasClosedDiscussion && !hasDisabledButton;
				})
				.map(function(child) {
					return {
						label: document.createTextNode(child.title),
						value: String(child.section),
						checked: true
					};
				})
		});
	}
	form.append({ type: 'submit' });

	var result = form.render();
	Window.setContent(result);
	Window.display();

	var sub_group = result.getElementsByTagName('select')[0]; // hack

	var resultData = {
		title: title,
		sectionId: sectionId,
		section: parseInt(section, 10),
		parentSection: parseInt(parentSection, 10),
		noop: noop,
		childSections: childSections
	};
	$(result).data('resultData', resultData);
	// worker function to create the combo box entries
	var createEntries = function(contents, container) {
		$.each(contents, function(itemKey, itemProperties) {
			var key = typeof itemKey === 'string' ? itemKey : itemProperties.value;

			var elem = new Morebits.QuickForm.Element({
				type: 'option',
				label: key + '：' + itemProperties.label,
				value: key,
				selected: itemProperties.selected,
				disabled: (Twinkle.getPref('XfdClose') !== 'all' && itemProperties.adminonly) || itemProperties.disabled,
				hidden: itemProperties.hidden
			});
			var elemRendered = container.appendChild(elem.render());
			$(elemRendered).data('messageData', itemProperties);
		});
	};

	Twinkle.close.codes.xfd.forEach(function(group) {
		var optgroup = new Morebits.QuickForm.Element({
			type: 'optgroup',
			label: group.key
		});
		optgroup = optgroup.render();
		sub_group.appendChild(optgroup);
		// create the options
		createEntries(group.value, optgroup);
	});

	var evt = document.createEvent('Event');
	evt.initEvent('change', true, true);
	result.sub_group.dispatchEvent(evt);
};

Twinkle.close.callback.xfd.change_operation = function twinklecloseCallbackXfdChangeOperation(e) {
	var noop = e.target.checked;
	$(e.target.form).data('resultData').userNoop = noop;
	var code = e.target.form.sub_group.value;
	var messageData = $(e.target.form.sub_group).find('option[value="' + code + '"]').data('messageData');
	var talkpage = e.target.form.talkpage;
	var redirects = e.target.form.redirects;
	if (noop || messageData.action === 'keep') {
		if (talkpage) {
			talkpage.checked = false;
			talkpage.disabled = true;
		}
		if (redirects) {
			redirects.checked = false;
			redirects.disabled = true;
		}
	} else {
		if (talkpage) {
			talkpage.checked = true;
			talkpage.disabled = false;
		}
		if (redirects) {
			redirects.checked = true;
			redirects.disabled = false;
		}
	}
};

Twinkle.close.callback.xfd.change_code = function twinklecloseCallbackXfdChangeCode(e) {
	var resultData = $(e.target.form).data('resultData');
	var messageData = $(e.target).find('option[value="' + e.target.value + '"]').data('messageData');
	var noop = e.target.form.noop;
	var sdreason = e.target.form.sdreason;
	var talkpage = e.target.form.talkpage;
	var redirects = e.target.form.redirects;
	if (resultData.noop || messageData.action === 'noop') {
		noop.checked = true;
		noop.disabled = true;
		if (talkpage) {
			talkpage.checked = false;
			talkpage.disabled = true;
		}
		if (redirects) {
			redirects.checked = false;
			redirects.disabled = true;
		}
	} else {
		var isKeepAction = messageData.action === 'keep';
		if (!Morebits.userIsSysop && !isKeepAction) {
			noop.checked = true;
			noop.disabled = true;
		} else {
			// restore the user's own choice after an option that forced the tick
			noop.checked = Boolean(resultData.userNoop);
			noop.disabled = false;
		}
		var skipDeletion = isKeepAction || noop.checked;
		if (talkpage) {
			talkpage.checked = !skipDeletion;
			talkpage.disabled = skipDeletion;
		}
		if (redirects) {
			redirects.checked = !skipDeletion;
			redirects.disabled = skipDeletion;
		}
		if (sdreason) {
			if (e.target.value === 'sd') {
				sdreason.parentElement.removeAttribute('hidden');
			} else {
				sdreason.parentElement.setAttribute('hidden', '');
			}
		}
	}

};

Twinkle.close.callback.xfd.evaluate = function twinklecloseCallbackXfdEvaluate(e) {
	var code = e.target.sub_group.value;
	var resultData = $(e.target).data('resultData');
	var messageData = $(e.target.sub_group).find('option[value="' + code + '"]').data('messageData');
	var noop = e.target.noop.checked;
	var sdreason = e.target.sdreason ? e.target.sdreason.value : '';
	var talkpage = e.target.talkpage && e.target.talkpage.checked;
	var redirects = e.target.redirects && e.target.redirects.checked;
	var isBatch = Boolean(resultData.childSections && resultData.childSections.length > 0);
	var selectedPages = [];
	if (isBatch) {
		var checkedSections = e.target.getChecked('pages');
		if (checkedSections.length === 0) {
			alert(conv({ hans: '请至少选择一个页面', hant: '請至少選擇一個頁面' }));
			return;
		}
		resultData.childSections.forEach(function(child) {
			if (checkedSections.indexOf(String(child.section)) !== -1) {
				selectedPages.push({
					title: child.title,
					section: child.section,
					batchOrdinal: child.batchOrdinal
				});
			}
		});
	}
	var params = {
		title: resultData.title,
		sectionId: resultData.sectionId,
		code: code,
		remark: e.target.remark.value,
		sdreason: sdreason,
		section: resultData.section,
		parentSection: resultData.parentSection,
		messageData: messageData,
		noop: noop,
		talkpage: talkpage,
		redirects: redirects,
		selectedPages: selectedPages,
		isBatch: isBatch
	};

	Morebits.SimpleWindow.setButtonsEnabled(false);
	Morebits.Status.init(e.target);

	Morebits.wiki.actionCompleted.notice = '操作完成';

	if (params.isBatch) {
		params.lastSection = resultData.childSections[resultData.childSections.length - 1].section;
		if (noop || messageData.action === 'noop') {
			Twinkle.close.callbacks.xfd.batchTalkend(params);
		} else {
			Twinkle.close.callbacks.xfd.batchProcess(params);
		}
	} else if (noop || messageData.action === 'noop') {
		Twinkle.close.callbacks.xfd.talkend(params);
	} else {
		switch (messageData.action) {
			case 'del':
				Twinkle.close.callbacks.xfd.del(params);
				break;
			case 'keep':
				var wikipedia_page = new Morebits.wiki.Page(params.title, conv({ hans: '移除存废讨论模板', hant: '移除存廢討論模板' }));
				wikipedia_page.setCallbackParameters(params);
				wikipedia_page.load(Twinkle.close.callbacks.xfd.keep);
				break;
			default:
				alert('Twinkle.close：未定义 ' + code);

		}
	}
};

Twinkle.close.callbacks = {};

Twinkle.close.callbacks.rfpp = function twinklecloseCallbacksRfpp(pageobj) {
	Twinkle.close.verifySection(pageobj, function() {
		var params = pageobj.getCallbackParameters();
		var text = pageobj.getPageText().trim();
		var template = '{{RFPP|' + params.code + '}}';
		if (params.remark) {
			template += (params.code === 'n' ? '' : '：') + Morebits.string.appendPunctuation(params.remark);
		}

		text += '\n: ' + template + '--~~~~';

		pageobj.setPageText(text);
		pageobj.setEditSummary('/* ' + params.title + ' */ ' + params.messageData.label);
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.save(Twinkle.close.disableLink);
	});
};

Twinkle.close.callbacks.vip = function twinklecloseCallbacksVip(pageobj) {
	Twinkle.close.verifySection(pageobj, function() {
		var params = pageobj.getCallbackParameters();
		var text = pageobj.getPageText().trim();
		var template = '{{VIP|' + params.code;
		if (params.last_seen) {
			template += '|' + (/=/.test(params.last_seen) ? '2=' : '') + params.last_seen;
		}
		template += '}}';
		if (params.remark) {
			template += '：' + Morebits.string.appendPunctuation(params.remark);
		}
		var reply = template + '--~~~~';
		var newText = text.replace(/^(\*\s*[处處]理[：:])[ \t]*(?:<!--[^\n]*?-->)?[ \t]*$/m, function(_, prefix) {
			return prefix + reply;
		});
		if (newText === text) {
			newText = text + '\n* 處理：' + reply;
		}
		pageobj.setPageText(newText);
		pageobj.setEditSummary('/* ' + params.title + ' */ ' + (params.messageData.value || params.messageData.label));
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.save(Twinkle.close.disableLink);
	});
};

Twinkle.close.callbacks.xfd = {
	batchProcess: function(params) {
		var runBatch = function(sdSummary) {
			var succeededPages = [];
			var batchOperation = new Morebits.BatchOperation(conv({ hans: '正在批量处理页面', hant: '正在批次處理頁面' }));
			batchOperation.setOption('chunkSize', Twinkle.getPref('batchChunks'));
			batchOperation.setOption('preserveIndividualStatusLines', true);
			batchOperation.setPageList(params.selectedPages);
			batchOperation.run(function(page) {
				var pageParams = {
					title: page.title,
					code: params.code,
					remark: params.remark,
					sdreason: params.sdreason,
					sdSummary: sdSummary,
					section: page.section,
					messageData: params.messageData,
					talkpage: params.talkpage,
					redirects: params.redirects,
					isBatch: true,
					onSuccess: function(arg) {
						succeededPages.push(page);
						batchOperation.workerSuccess(arg);
					},
					onFailure: batchOperation.workerFailure
				};

				switch (params.messageData.action) {
					case 'del':
						Twinkle.close.callbacks.xfd.del(pageParams);
						break;
					case 'keep':
						var wikipedia_page = new Morebits.wiki.Page(
							pageParams.title,
							conv({ hans: '移除存废讨论模板', hant: '移除存廢討論模板' }) + '：' + pageParams.title
						);
						wikipedia_page.setCallbackParameters(pageParams);
						wikipedia_page.load(Twinkle.close.callbacks.xfd.keep, pageParams.onFailure);
						break;
					default:
						Morebits.Status.error(conv({ hans: '批量操作出错', hant: '批次操作出錯' }), 'Twinkle.close：未定义 ' + params.code);
						batchOperation.workerFailure();
				}
			}, function() {
				if (succeededPages.length === 0) {
					Morebits.Status.warn(conv({ hans: '批量操作', hant: '批次操作' }), conv({ hans: '没有成功处理的页面，跳过关闭讨论', hant: '沒有成功處理的頁面，略過關閉討論' }));
					return;
				}
				params.selectedPages = params.selectedPages.filter(function(p) {
					return succeededPages.indexOf(p) !== -1;
				});
				Twinkle.close.callbacks.xfd.batchTalkend(params);
			});
		};

		var start = function() {
			if (params.messageData.action !== 'del' || params.code !== 'sd') {
				runBatch();
				return;
			}
			Twinkle.speedy.callbacks.parseWikitext(params.selectedPages[0].title, '{{delete|' + params.sdreason + '}}', function(reason) {
				reason = prompt(conv({ hans: '输入删除理由，或点击确定以接受自动生成的：', hant: '輸入刪除理由，或點選確定以接受自動生成的：' }), reason);
				if (reason === null || !reason.trim()) {
					Morebits.Status.warn(conv({ hans: '批量操作', hant: '批次操作' }), conv({ hans: '没有执行删除，讨论保持开启', hant: '沒有執行刪除，討論保持開啟' }));
				} else {
					runBatch(reason.trim());
				}
			});
		};

		var logPage = new Morebits.wiki.Page(mw.config.get('wgPageName'), conv({ hans: '检查讨论章节', hant: '檢查討論章節' }));
		logPage.load(function(pageobj) {
			var sections = Twinkle.close.callbacks.xfd.splitSections(pageobj.getPageText());
			var used = {};
			var invalid = params.selectedPages.filter(function(page) {
				var idx = Twinkle.close.callbacks.xfd.findSectionIndex(sections, page);
				if (idx === -1 || used[idx] || sections[idx].indexOf('{{delh') !== -1) {
					return true;
				}
				used[idx] = true;
				return false;
			});
			if (invalid.length) {
				pageobj.getStatusElement().error(conv({ hans: '以下页面的讨论章节无法定位或已关闭，整批中止，未做任何修改：', hant: '以下頁面的討論章節無法定位或已關閉，整批中止，未做任何修改：' }) +
					invalid.map(function(page) {
						return page.title;
					}).join('、'));
				return;
			}
			pageobj.getStatusElement().info('完成');
			start();
		});
	},

	splitSections: function(text) {
		return ('\n' + text).split(/(?=\n={1,3}(?!=)[^\n]*={1,3}[ \t]*(?:<!--(?:[^\n-]|-[^\n-]|--+[^\n>-])*-*-->[ \t]*)*(?:\n|$))/);
	},

	// the n-th level 2 heading in the source, ignoring commented out ones
	findBatchIndex: function(sections, ordinal) {
		var before = '';
		var count = -1;
		for (var i = 0; i < sections.length; i++) {
			if (/^\n==(?!=)/.test(sections[i]) && before.lastIndexOf('<!--') <= before.lastIndexOf('-->') && ++count === ordinal) {
				return i;
			}
			before += sections[i];
		}
		return -1;
	},

	findSectionIndex: function(sections, page) {
		var matchH3Title = function(sec) {
			var firstLine = sec && sec.split('\n')[1];
			var m = firstLine && /^===(?!=)[^\n]*\[\[:?([^\]|#]+)/.exec(firstLine);
			if (!m) {
				return false;
			}
			var found = m[1].trim().replace(/_/g, ' ');
			var target = page.title.trim().replace(/_/g, ' ');
			if (found === target) {
				return true;
			}
			var t1 = mw.Title.newFromText(found);
			var t2 = mw.Title.newFromText(target);
			return Boolean(t1 && t2 && t1.getPrefixedText() === t2.getPrefixedText());
		};
		var parentIdx = Twinkle.close.callbacks.xfd.findBatchIndex(sections, page.batchOrdinal);
		if (parentIdx === -1) {
			return -1;
		}
		var matches = [];
		for (var i = parentIdx + 1; i < sections.length && /^\n===(?!=)/.test(sections[i]); i++) {
			if (matchH3Title(sections[i])) {
				matches.push(i);
			}
		}
		return matches.length === 1 ? matches[0] : -1;
	},

	batchTalkend: function(params) {
		var wikipedia_page = new Morebits.wiki.Page(mw.config.get('wgPageName'), conv({ hans: '批量关闭讨论', hant: '批次關閉討論' }));
		wikipedia_page.setCallbackParameters(params);
		wikipedia_page.load(Twinkle.close.callbacks.xfd.batchSaveTalk);
	},

	batchSaveTalk: function(pageobj) {
		var statelem = pageobj.getStatusElement();
		var text = pageobj.getPageText();
		var params = pageobj.getCallbackParameters();
		var sectionParsedText = Twinkle.close.callbacks.xfd.splitSections(text);

		var matchedPages = [];
		var parentIdx = -1;
		params.selectedPages.forEach(function(page) {
			var secIdx = Twinkle.close.callbacks.xfd.findSectionIndex(sectionParsedText, page);
			if (secIdx === -1) {
				Morebits.Status.warn(page.title, conv({ hans: '未找到对应章节，已跳过', hant: '未找到對應章節，已略過' }));
				return;
			}
			if (parentIdx === -1) {
				for (var i = secIdx - 1; i >= 1; i--) {
					if (/^\n==(?!=)/.test(sectionParsedText[i])) {
						parentIdx = i;
						break;
					}
				}
			}
			matchedPages.push({ page: page, secIdx: secIdx });
		});

		var lastIdx = params.lastSection;
		if (parentIdx !== -1) {
			lastIdx = parentIdx;
			for (var i = parentIdx + 1; i < sectionParsedText.length; i++) {
				if (/^\n===(?!=)/.test(sectionParsedText[i])) {
					lastIdx = i;
				} else {
					break;
				}
			}
		}

		var reason, relistSections, relistHeader, relistFooter, dateStr, logtitle;
		var originalLastSection = sectionParsedText[lastIdx] || '';
		var closedPages = [];
		if (params.code === 'relist') {
			dateStr = new Morebits.Date().format('YYYY/MM/DD', 'utc');
			logtitle = 'Wikipedia:頁面存廢討論/記錄/' + dateStr;
			reason = '重新提交到[[' + logtitle + '|' + dateStr + ']]';
			relistHeader = (sectionParsedText[parentIdx !== -1 ? parentIdx : params.section] || '').trim();
			relistSections = [];
		} else {
			reason = params.messageData.value || params.messageData.label;
		}

		matchedPages.forEach(function(entry) {
			var page = entry.page;
			var secIdx = entry.secIdx;
			var sectionText = sectionParsedText[secIdx];
			if (sectionText.indexOf('{{delh') !== -1) {
				Morebits.Status.warn(page.title, conv({ hans: '讨论已被关闭，已跳过', hant: '討論已被關閉，已略過' }));
				return;
			}

			var sbegin = sectionText.indexOf('<section begin=backlog />') !== -1;
			var send = sectionText.indexOf('<section end=backlog />') !== -1;
			sectionText = sectionText.replace('\n<section begin=backlog />', '');
			sectionText = sectionText.replace('\n<section end=backlog />', '');

			var bar = sectionText.split('\n----\n');
			var split = bar[0].split('\n');

			var closedSection = '\n' + split[1] + '\n{{delh|' + params.code + '}}\n';

			if (params.code === 'relist') {
				closedSection += '{{Relisted}}到[[' + logtitle + '#' + page.title + ']]。';
				relistSections.push(bar[0].replace(/<!-- Twinkle:.+-->\n?/, '').trim());
				if (secIdx === lastIdx && bar.length > 1) {
					relistFooter = bar.slice(1).join('\n----\n').trim();
				}
			} else {
				closedSection += split.slice(2).join('\n');
				closedSection += '\n<hr>\n: ' + reason;
				if (params.remark) {
					closedSection += '：' + Morebits.string.appendPunctuation(params.remark);
				} else {
					closedSection += '。';
				}
			}

			if (!Morebits.userIsSysop) {
				closedSection += '{{subst:NAC}}';
			}
			closedSection += '--~~~~\n{{delf}}';

			if (bar[1]) {
				closedSection += '\n----\n' + bar.slice(1).join('\n----\n');
			}
			if (send) {
				closedSection += '\n<section end=backlog />';
			}
			if (sbegin) {
				closedSection += '\n<section begin=backlog />';
			}

			sectionParsedText[secIdx] = closedSection;
			closedPages.push(page);
		});

		if (closedPages.length === 0) {
			statelem.warn(conv({ hans: '未找到需要关闭的讨论', hant: '未找到需要關閉的討論' }));
			return;
		}

		pageobj.setPageText(sectionParsedText.join('').slice(1));
		pageobj.setEditSummary(reason + '（' + closedPages.length + '個討論）');
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.setCreateOption('nocreate');
		pageobj.save(function() {
			if (params.code === 'relist') {
				var logpage = new Morebits.wiki.Page(logtitle, conv({ hans: '批量重新提交', hant: '批次重新提交' }));
				var relistParam = {
					relistHeader: relistHeader,
					relistSections: relistSections,
					relistFooter: relistFooter,
					lastSection: originalLastSection,
					remark: params.remark,
					sourceTitle: pageobj.getPageName(),
					parentSectionTitle: params.title,
					parentSectionId: params.sectionId || params.title,
					onSuccess: function() {
						Twinkle.close.callbacks.xfd.batchRetag(closedPages, dateStr);
					},
					onFailure: function() {
						Morebits.Status.error(conv({ hans: '批量重新提交', hant: '批次重新提交' }), conv({ hans: '原讨论已关闭，但写入今日记录页失败，条目未重新标记，请手动处理', hant: '原討論已關閉，但寫入今日記錄頁失敗，條目未重新標記，請手動處理' }));
					}
				};
				logpage.setCallbackParameters(relistParam);
				logpage.load(Twinkle.close.callbacks.xfd.batchRelistToday, relistParam.onFailure);
			}

			closedPages.forEach(function(page) {
				$('a.twinkle-close-button[data-section="' + page.section + '"]').addClass('twinkle-close-button-disabled');
			});

			var $childLinks = $('a.twinkle-close-button[data-parent-section="' + params.section + '"]');
			if ($childLinks.length && $childLinks.filter('.twinkle-close-button-disabled').length === $childLinks.length) {
				$('a.twinkle-close-button[data-section="' + params.section + '"]').addClass('twinkle-close-button-disabled');
			}
			Morebits.Status.info(params.code === 'relist' ? conv({ hans: '批量重新提交', hant: '批次重新提交' }) : conv({ hans: '批量处理完成', hant: '批次處理完成' }),
				conv({ hans: '成功关闭 ', hant: '成功關閉 ' }) + closedPages.length + conv({ hans: ' 个讨论', hant: ' 個討論' }));
		});
	},

	batchRetag: function(pages, dateStr) {
		var succeeded = [];
		var retagger = new Morebits.BatchOperation(conv({ hans: '正在重新标记页面', hant: '正在重新標記頁面' }));
		retagger.setOption('chunkSize', Twinkle.getPref('batchChunks'));
		retagger.setOption('preserveIndividualStatusLines', true);
		retagger.setPageList(pages);
		retagger.run(function(page) {
			var relistedPage = new Morebits.wiki.Page(page.title, conv({ hans: '重新标记', hant: '重新標記' }) + '：' + page.title);
			relistedPage.setCallbackParameters({
				date: dateStr,
				onSuccess: function(arg) {
					succeeded.push(page);
					retagger.workerSuccess(arg);
				},
				onFailure: retagger.workerFailure
			});
			relistedPage.load(Twinkle.close.callbacks.xfd.retaggingArticle, retagger.workerFailure);
		}, function() {
			var failed = pages.filter(function(page) {
				return succeeded.indexOf(page) === -1;
			});
			if (failed.length) {
				Morebits.Status.warn(conv({ hans: '批量重新提交结束', hant: '批次重新提交結束' }), conv({ hans: '以下页面重新标记失败，请手动处理：', hant: '以下頁面重新標記失敗，請手動處理：' }) +
					failed.map(function(page) {
						return page.title;
					}).join('、'));
			} else {
				Morebits.Status.info(conv({ hans: '批量处理完成', hant: '批次處理完成' }), conv({ hans: '已重新提交 ', hant: '已重新提交 ' }) + pages.length + conv({ hans: ' 个页面', hant: ' 個頁面' }));
			}
		});
	},

	batchRelistToday: function(pageobj) {
		var params = pageobj.getCallbackParameters();
		var statelem = pageobj.getStatusElement();
		var text = pageobj.getPageText();
		var sourceDateStr = params.sourceTitle.replace('Wikipedia:頁面存廢討論/記錄/', '');
		var sourceAnchor = params.sourceTitle + '#' + params.parentSectionId;

		var relistSummary = '/* ' + params.parentSectionTitle + ' */ 重新提交自[[' + sourceAnchor + '|' + sourceDateStr + ']]';
		pageobj.setEditSummary(relistSummary);
		pageobj.setChangeTags(Twinkle.changeTags);

		var commentText = '<!-- Twinkle: ' + mw.config.get('wgUserName') + ' 的 ' + params.parentSectionId + '@' + sourceDateStr + ' 重新提交插入點，請勿變更或移除此行，除非不再於此頁重新提交 -->';

		if (text.indexOf(commentText) !== -1) {
			text = text.replace(commentText, function() {
				return params.relistSections.join('\n\n') + '\n\n' + commentText;
			});
			pageobj.setPageText(text);
			pageobj.save(params.onSuccess, params.onFailure);
		} else {
			var footer = params.relistFooter;
			if (footer === undefined) {
				var cleanLast = params.lastSection
					.replace('\n<section begin=backlog />', '')
					.replace('\n<section end=backlog />', '');
				var bar = cleanLast.split('\n----\n');
				var comment = bar[bar.length - 1];
				var m = comment.match(/({{[删刪]除}}理[據据].*)\n:?\s*(提[报報]以上[\s\S]*)/);
				if (m) {
					footer = m[1] + '\n: ' + m[2].trim();
				} else {
					statelem.warn(conv({ hans: '无法解析批量提删理据', hant: '無法解析批次提刪理據' }));
					footer = '';
				}
			}
			var appendText = '\n{{safesubst:SafeAfdHead}}\n' +
				params.relistHeader + '\n' +
				params.relistSections.join('\n\n') + '\n\n' +
				commentText + '\n----\n' +
				(footer ? footer + '\n' : '') +
				'{{subst:Relist' + (params.remark ? '|1=' + params.remark : '') + '|from=' + sourceAnchor + '}}';
			pageobj.setAppendText(appendText);
			pageobj.setCreateOption('recreate');
			pageobj.append(params.onSuccess, params.onFailure);
		}
	},

	del: function (params) {
		Morebits.wiki.addCheckpoint();

		var page = new Morebits.wiki.Page(params.title, conv({ hans: '删除页面', hant: '刪除頁面' }) + (params.isBatch ? '：' + params.title : ''));

		var deleteExtras = function() {
			var query, wikipedia_api;
			if (params.redirects) {
				query = {
					action: 'query',
					titles: params.title,
					prop: 'redirects',
					rdlimit: 'max' // 500 is max for normal users, 5000 for bots and sysops
				};
				wikipedia_api = new Morebits.wiki.Api(conv({ hans: '正在获取重定向', hant: '正在取得重新導向' }), query, Twinkle.close.callbacks.xfd.deleteRedirectsMain);
				wikipedia_api.params = params;
				wikipedia_api.post();
			}
			if (params.talkpage) {
				var pageTitle = mw.Title.newFromText(params.title);
				if (pageTitle && pageTitle.namespace % 2 === 0 && pageTitle.namespace !== 2) {
					pageTitle.namespace++;  // now pageTitle is the talk page title!
					query = {
						action: 'query',
						titles: pageTitle.toText()
					};
					wikipedia_api = new Morebits.wiki.Api(conv({ hans: '正在检查讨论页面是否存在', hant: '正在檢查討論頁面是否存在' }), query, Twinkle.close.callbacks.xfd.deleteTalk);
					wikipedia_api.params = params;
					wikipedia_api.params.talkPage = pageTitle.toText();
					wikipedia_api.post();
				}
			}
		};

		if (params.code === 'sd' && params.sdSummary === undefined) {
			Twinkle.speedy.callbacks.parseWikitext(params.title, '{{delete|' + params.sdreason + '}}', function(reason) {
				reason = prompt(conv({ hans: '输入删除理由，或点击确定以接受自动生成的：', hant: '輸入刪除理由，或點選確定以接受自動生成的：' }), reason);
				if (reason === null || !reason.trim()) {
					page.getStatusElement().warn(conv({ hans: '没有执行删除', hant: '沒有執行刪除' }));
					if (params.isBatch) {
						params.onFailure(page);
					}
				} else {
					page.setEditSummary(reason);
					page.setChangeTags(Twinkle.changeTags);
					page.deletePage(function() {
						deleteExtras();
						if (params.isBatch) {
							params.onSuccess(page);
						} else {
							page.getStatusElement().info('完成');
							Twinkle.close.callbacks.xfd.talkend(params);
						}
					}, params.isBatch ? params.onFailure : null);
				}
			});
		} else {
			page.setEditSummary(params.sdSummary || conv({ hans: '存废讨论通过：[[', hant: '存廢討論通過：[[' }) + mw.config.get('wgPageName') + '#' + params.title + ']]');
			page.setChangeTags(Twinkle.changeTags);
			page.deletePage(function() {
				deleteExtras();
				if (params.isBatch) {
					params.onSuccess(page);
				} else {
					page.getStatusElement().info('完成');
					Twinkle.close.callbacks.xfd.talkend(params);
				}
			}, params.isBatch ? params.onFailure : null);
		}
		Morebits.wiki.removeCheckpoint();
	},
	deleteRedirectsMain: function(apiobj) {
		var xml = apiobj.responseXML;
		var pages = $(xml).find('rd').map(function() {
			return $(this).attr('title');
		}).get();
		if (!pages.length) {
			return;
		}

		var redirectDeleter = new Morebits.BatchOperation(conv({ hans: '正在删除到 ', hant: '正在刪除到 ' }) + apiobj.params.title + conv({ hans: ' 的重定向', hant: ' 的重新導向' }));
		redirectDeleter.setOption('chunkSize', Twinkle.getPref('batchdeleteChunks'));
		redirectDeleter.setPageList(pages);
		redirectDeleter.run(function(pageName) {
			var wikipedia_page = new Morebits.wiki.Page(pageName, conv({ hans: '正在删除 ', hant: '正在刪除 ' }) + pageName);
			wikipedia_page.setEditSummary('[[WP:CSD#G15|G15]]: ' + conv({ hans: '指向已删页面“', hant: '指向已刪頁面「' }) + apiobj.params.title + conv({ hans: '”的重定向', hant: '」的重新導向' }));
			wikipedia_page.setChangeTags(Twinkle.changeTags);
			wikipedia_page.deletePage(redirectDeleter.workerSuccess, redirectDeleter.workerFailure);
		});
	},
	deleteTalk: function(apiobj) {
		var xml = apiobj.responseXML;
		var exists = $(xml).find('page:not([missing])').length > 0;

		if (!exists) {
			// no talk page; forget about it
			return;
		}

		var page = new Morebits.wiki.Page(apiobj.params.talkPage, conv({ hans: '正在删除页面 ', hant: '正在刪除頁面 ' }) + apiobj.params.title + conv({ hans: ' 的讨论页', hant: ' 的討論頁' }));
		page.setEditSummary('[[WP:CSD#G15|G15]]: ' + conv({ hans: '已删页面“', hant: '已刪頁面「' }) + apiobj.params.title + conv({ hans: '”的[[Wikipedia:讨论页|讨论页]]', hant: '」的[[Wikipedia:討論頁|討論頁]]' }));
		page.setChangeTags(Twinkle.changeTags);
		page.deletePage();
	},
	keep: function (pageobj) {
		var statelem = pageobj.getStatusElement();
		var params = pageobj.getCallbackParameters();

		if (!pageobj.exists()) {
			statelem.error(conv({ hans: '页面不存在，可能已被删除', hant: '頁面不存在，可能已被刪除' }));
			if (params.isBatch && params.onFailure) {
				params.onFailure(pageobj);
			}
			return;
		}

		var text = pageobj.getPageText();

		var pagetitle = mw.Title.newFromText(params.title);
		if (pagetitle && pagetitle.getNamespaceId() % 2 === 0) {
			var talkpagetitle = new mw.Title(pagetitle.getMainText(), pagetitle.getNamespaceId() + 1);
			var talkpage = new Morebits.wiki.Page(talkpagetitle.toString(), conv({ hans: '标记讨论页', hant: '標記討論頁' }));
			var reason = params.messageData.value || params.messageData.label;
			var vfdkept = '{{Old vfd multi|' + mw.config.get('wgPageName').split('/').slice(2).join('/') + '|' + reason + '}}\n';
			talkpage.setPrependText(vfdkept);
			talkpage.setEditSummary('[[' + mw.config.get('wgPageName') + '#' + params.title + ']]：' + reason);
			talkpage.setChangeTags(Twinkle.changeTags);
			talkpage.setCreateOption('recreate');
			talkpage.prepend();
		}

		var newtext = text.replace(/<noinclude>\s*\{\{([rsaiftcmv]fd)(\|(?:\{\{[^{}]*\}\}|[^{}])*)?\}\}\s*<\/noinclude>\s*/gi, '');
		newtext = newtext.replace(/\{\{([rsaiftcmv]fd)(\|(?:\{\{[^{}]*\}\}|[^{}])*)?\}\}\s*/gi, '');
		if (params.code !== 'tk') {
			newtext = newtext.replace(/\{\{(Fame|MAIR|知名度|重要性|Notability|显著性|顯著性|知名度不足|人物重要性|重要性不足|Notable|关注度|關注度|关注度不足|關注度不足|重要|重要度|收錄標準|收录标准)(\|(?:\{\{[^{}]*\}\}|[^{}])*)?\}\}\n*/gi, '');
			newtext = newtext.replace(/\{\{(substub|小小作品|cod|小小條目|小小条目)(\|(?:\{\{[^{}]*\}\}|[^{}])*)?\}\}\n*/gi, '');
		}
		if (params.code === 'mergeapproved') {
			var tag = '{{subst:Merge approved/auto|discuss=' + mw.config.get('wgPageName') + '#' + params.title + '}}\n';

			// Insert tag after short description or any hatnotes
			var wikipage = new Morebits.wikitext.Page(newtext);
			newtext = wikipage.insertAfterTemplates(tag, Twinkle.hatnoteRegex).getText();
		}
		if (newtext === text) {
			statelem.warn(conv({ hans: '未找到存废讨论模板，可能已被移除', hant: '未找到存廢討論模板，可能已被移除' }));
			if (params.isBatch) {
				if (params.onSuccess) {
					params.onSuccess(pageobj);
				}
			} else {
				Twinkle.close.callbacks.xfd.talkend(params);
			}
			return;
		}
		var editsummary = conv({ hans: '存废讨论关闭：[[', hant: '存廢討論關閉：[[' }) + mw.config.get('wgPageName') + '#' + params.title + ']]';

		pageobj.setPageText(newtext);
		pageobj.setEditSummary(editsummary);
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.setCreateOption('nocreate');
		pageobj.save(
			params.isBatch ? params.onSuccess : Twinkle.close.callbacks.xfd.keepComplete,
			params.isBatch ? params.onFailure : null
		);
	},
	keepComplete: function (pageobj) {
		var params = pageobj.getCallbackParameters();
		Twinkle.close.callbacks.xfd.talkend(params);
	},

	talkend: function (params) {
		var wikipedia_page = new Morebits.wiki.Page(mw.config.get('wgPageName'), conv({ hans: '关闭讨论', hant: '關閉討論' }));
		wikipedia_page.setCallbackParameters(params);
		wikipedia_page.setPageSection(params.section);
		wikipedia_page.load(Twinkle.close.callbacks.xfd.saveTalk);
	},
	saveTalk: function (pageobj) {
		var statelem = pageobj.getStatusElement();
		var text = pageobj.getPageText();
		var params = pageobj.getCallbackParameters();

		if (text.indexOf('{{delh') !== -1) {
			statelem.error(conv({ hans: '讨论已被关闭', hant: '討論已被關閉' }));
			return;
		}

		var sbegin = text.indexOf('<section begin=backlog />') !== -1;
		var send = text.indexOf('<section end=backlog />') !== -1;
		text = text.replace('\n<section begin=backlog />', '');
		text = text.replace('\n<section end=backlog />', '');

		var bar = text.split('\n----\n');
		var split = bar[0].split('\n');

		text = split[0] + '\n{{delh|' + params.code + '}}\n';
		var reason;
		if (params.code === 'relist') {
			var dateStr = new Morebits.Date().format('YYYY/MM/DD', 'utc');
			var logtitle = 'Wikipedia:頁面存廢討論/記錄/' + dateStr;
			text += '{{Relisted}}到[[' + logtitle + '#' + params.title + ']]。';
			reason = '重新提交到[[' + logtitle + '#' + params.title + '|' + dateStr + ']]';

			var relist_params = {
				title: params.title,
				source: pageobj.getPageName(),
				text: split.join('\n'),
				comment: params.remark
			};
			var logpage = new Morebits.wiki.Page(logtitle, '重新提交');
			if (params.parentSection > 0) {
				Morebits.Status.info(conv({ hans: '信息', hant: '資訊' }), conv({ hans: '正在获取批量提删理据…', hant: '正在取得批量提刪理據…' }));
				var api = new mw.Api();
				api.get({
					action: 'query',
					format: 'json',
					prop: 'revisions',
					titles: pageobj.getPageName(),
					formatversion: 2,
					rvprop: 'content',
					rvsection: params.parentSection
				}).then(function (data) {
					var content = data.query.pages[0].revisions[0].content;
					relist_params.batchText = content;
					relist_params.parentSection = params.parentSection;
					logpage.setCallbackParameters(relist_params);
					logpage.load(Twinkle.close.callbacks.xfd.relistToday);
				});
			} else {
				logpage.setCallbackParameters(relist_params);
				logpage.load(Twinkle.close.callbacks.xfd.relistToday);
			}

			var article_params = {
				date: dateStr
			};
			var articlepage = new Morebits.wiki.Page(params.title, conv({ hans: '重新标记', hant: '重新標記' }));
			articlepage.setCallbackParameters(article_params);
			articlepage.load(Twinkle.close.callbacks.xfd.retaggingArticle);
		} else {
			text += split.slice(1).join('\n');
			reason = params.messageData.value || params.messageData.label;
			text += '\n<hr>\n: ' + reason;
			if (params.remark) {
				text += '：' + Morebits.string.appendPunctuation(params.remark);
			} else {
				text += '。';
			}
		}
		if (!Morebits.userIsSysop) {
			text += '{{subst:NAC}}';
		}
		text += '--~~~~\n{{delf}}';

		if (bar[1]) {
			text += '\n----\n' + bar.slice(1).join('\n----\n');
		}
		if (send) {
			text += '\n<section end=backlog />';
		}
		if (sbegin) {
			// guaranteed to be at tne end?
			text += '\n<section begin=backlog />';
		}

		pageobj.setPageText(text);
		pageobj.setEditSummary('/* ' + params.title + ' */ ' + reason);
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.setCreateOption('nocreate');
		pageobj.save(Twinkle.close.disableLink);
	},

	relistToday: function (pageobj) {
		var params = pageobj.getCallbackParameters();
		var lines = params.text.replace(/<!-- Twinkle:.+-->\n?/, '').trim();
		var appendText = '\n{{safesubst:SafeAfdHead}}\n';
		var append = true, text;
		var dateStr = params.source.replace('Wikipedia:頁面存廢討論/記錄/', '');
		var sourceAnchor = params.source + '#' + params.title;
		var relistFrom = sourceAnchor;

		if (params.batchText) {
			text = pageobj.getPageText();
			var parentSectionId = $('.mw-heading[data-section="' + params.parentSection + '"]').find('h2').attr('id');
			if (parentSectionId) {
				relistFrom = params.source + '#' + parentSectionId;
			}
			var commentText = '<!-- Twinkle: ' + mw.config.get('wgUserName') + ' 的 ' + parentSectionId + '@' + dateStr + ' 重新提交插入點，請勿變更或移除此行，除非不再於此頁重新提交 -->';

			if (text.indexOf(commentText) !== -1) {
				text = text.replace(commentText, function() {
					return lines + '\n\n' + commentText;
				});
				append = false;
			} else {
				// batch section title
				var headerMatch = params.batchText.match(/^\s*==\s*.+?\s*==/);
				if (headerMatch) {
					appendText += headerMatch[0].trim() + '\n';
				} else {
					Morebits.Status.warn(conv({ hans: '信息', hant: '資訊' }), conv({ hans: '无法解析原批量提删标题，使用默认标题', hant: '無法解析原批次提刪標題，使用默認標題' }));
					appendText += '== 批量提刪 ==\n';
				}
				appendText += lines + '\n\n' + commentText + '\n----\n';
				var cleanBatch = params.batchText
					.replace('\n<section begin=backlog />', '')
					.replace('\n<section end=backlog />', '');
				var bar = cleanBatch.split('\n----\n');
				var comment = bar[bar.length - 1];
				var m = comment.match(/({{[删刪]除}}理[據据].*)\n:?\s*(提[报報]以上[\s\S]*)/);
				if (m) {
					appendText += m[1] + '\n: ' + m[2].trim() + '\n';
				} else {
					Morebits.Status.warn(conv({ hans: '信息', hant: '資訊' }), conv({ hans: '无法解析批量提删理据', hant: '無法解析批次提刪理據' }));
				}
				appendText += '\n{{subst:Relist' + (params.comment ? '|1=' + params.comment : '') + '|from=' + relistFrom + '}}\n';
			}
		} else {
			appendText += lines + '\n{{subst:Relist' + (params.comment ? '|1=' + params.comment : '') + '|from=' + relistFrom + '}}\n';
		}

		pageobj.setEditSummary('/* ' + params.title + ' */ 重新提交自[[' + sourceAnchor + '|' + dateStr + ']]');
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.setCreateOption('recreate');
		if (append) {
			pageobj.setAppendText(appendText);
			pageobj.append();
		} else {
			pageobj.setPageText(text);
			pageobj.save();
		}
	},
	retaggingArticle: function (pageobj) {
		var statelem = pageobj.getStatusElement();
		// defaults to /doc for lua modules, which may not exist
		if (!pageobj.exists()) {
			statelem.error(conv({ hans: '页面不存在，可能已被删除', hant: '頁面不存在，可能已被刪除' }));
			var onFailure = pageobj.getCallbackParameters().onFailure;
			if (onFailure) {
				onFailure(pageobj);
			}
			return;
		}

		var params = pageobj.getCallbackParameters();
		var text = pageobj.getPageText();

		// HACK: match template w/ or w/o date param, and {{vfd|(reason)}} in one regex

		if (/{{[rsaiftcmv]fd\s*\|\s*[^|}]*}}/i.test(text) && !/{{[rsaiftcmv]fd\s*\|\s*date\s*=/i.test(text)) {
			text = text.replace(/({{[rsaiftcmv]fd[^|}]*)\|([^|}]*}})/i, '$1|date=' + params.date + '|$2');
		} else if (/{{[rsaiftcmv]fd\s*(\|.*)?\|\s*date\s*=[^|}]*.*}}/i.test(text)) {
			text = text.replace(/({{[rsaiftcmv]fd\s*(?:\|.*)?\|\s*date\s*=)[^|}]*(.*}})/i, '$1' + params.date + '$2');
		} else {
			Morebits.Status.warn(conv({ hans: '重新标记', hant: '重新標記' }), conv({ hans: '找不到提删模板，重新插入', hant: '找不到提刪模板，重新插入' }));
			// Insert tag after short description or any hatnotes
			var wikipage = new Morebits.wikitext.Page(text);
			var tag = '{{vfd|date=' + params.date + '}}\n';
			if (pageobj.getPageName().substring(0, 9) === 'Template:') {
				tag = '<noinclude>' + tag + '</noinclude>';
			}
			text = wikipage.insertAfterTemplates(tag, Twinkle.hatnoteRegex).getText();
		}

		pageobj.setPageText(text);
		pageobj.setEditSummary('重新提交到[[Wikipedia:頁面存廢討論/記錄/' + params.date + '#' + pageobj.getPageName() + ']]');
		pageobj.setChangeTags(Twinkle.changeTags);
		pageobj.save(params.onSuccess, params.onFailure);
	}
};

Twinkle.addInitCallback(Twinkle.close, 'close');
})();


// </nowiki>
