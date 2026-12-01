#include "usermgr.h"
#include "applyfrienditem.h"
#include "ui_applyfrienditem.h"

ApplyFriendItem::ApplyFriendItem(QWidget* parent) : ListItemBase(parent), ui(new Ui::ApplyFriendItem) {
    ui->setupUi(this);
    // 设置类型
    setItemType(ListItemType::APPLY_FRIEND_ITEM);
    // 添加好友的按钮
    ui->apply_friend_add_friend_btn->setState("normal", "hover", "press");
    ui->apply_friend_add_friend_btn->hide();

    // 点击只打开审批入口，结果由后续好友目录更新。
    connect(ui->apply_friend_add_friend_btn, &ClickedBtn::clicked, this, [this]() {
        emit this->friendApprovalRequested(_apply_info);
    });
}

void ApplyFriendItem::setInfo(std::shared_ptr<ApplyInfo> apply_info) {
    _apply_info = apply_info;
    // 设置图片大小以及自动缩放
    UserMgr::instance()->bindAvatar(ui->apply_friend_head_label, _apply_info->_apply_uid, _apply_info->_apply_icon);
    ui->apply_friend_head_label->setScaledContents(true);

    // 添加昵称
    ui->apply_friend_user_name_label->setText(_apply_info->_apply_name);
    // 添加请求信息
    ui->apply_friend_user_chat_label->setText(_apply_info->_description);

    showAddBtn(!_apply_info->_status);
}

void ApplyFriendItem::showAddBtn(bool bshow) {
    if (bshow) {
        ui->apply_friend_add_friend_btn->show();
        ui->apply_friend_already_add_label->hide();
        _added = false;
    } else {
        ui->apply_friend_add_friend_btn->hide();
        ui->apply_friend_already_add_label->setText(
            _apply_info && _apply_info->_status == 2 ? tr("已拒绝或失效") : tr("已添加"));
        ui->apply_friend_already_add_label->show();
        _added = true;
    }
}

QSize ApplyFriendItem::sizeHint() const {
    return QSize(250, 80);
}

int ApplyFriendItem::getUid() {
    return _apply_info->_apply_uid;
}

ApplyFriendItem::~ApplyFriendItem() {
    delete ui;
}
