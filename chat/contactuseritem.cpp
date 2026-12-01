#include "usermgr.h"
#include "contactuseritem.h"
#include "ui_contactuseritem.h"

ContactUserItem::ContactUserItem(QWidget* parent) : ListItemBase(parent), ui(new Ui::ContactUserItem) {
    ui->setupUi(this);
    // 设置当前item的类型
    setItemType(ListItemType::CONTACT_USER_ITEM);
    // 红点显示在最上层
    ui->red_point->raise();
    // 默认不显示红点
    showRedPoint(false);
}

ContactUserItem::~ContactUserItem() {
    delete ui;
}

QSize ContactUserItem::sizeHint() const {
    return QSize(250, 70);
}

void ContactUserItem::setInfo(std::shared_ptr<AuthInfo> auth_info) {
    _friend_info = std::make_shared<UserInfo>(auth_info);

    // 设置图片自动缩放
    UserMgr::instance()->bindAvatar(ui->contact_user_head_label, _friend_info->_uid, _friend_info->_icon);
    ui->contact_user_head_label->setScaledContents(true);

    ui->contact_user_name_label->setText(
        _friend_info->_backname.isEmpty() ? _friend_info->_name : _friend_info->_backname);
}

void ContactUserItem::setInfo(int uid, QString name, QString icon) {
    _friend_info = std::make_shared<UserInfo>(uid, name, icon);

    // 设置图片自动缩放
    UserMgr::instance()->bindAvatar(ui->contact_user_head_label, _friend_info->_uid, _friend_info->_icon);
    ui->contact_user_head_label->setScaledContents(true);

    ui->contact_user_name_label->setText(
        _friend_info->_backname.isEmpty() ? _friend_info->_name : _friend_info->_backname);
}

void ContactUserItem::setInfo(std::shared_ptr<UserInfo> friend_info) {
    _friend_info = friend_info;

    // 设置图片自动缩放
    UserMgr::instance()->bindAvatar(ui->contact_user_head_label, _friend_info->_uid, _friend_info->_icon);
    ui->contact_user_head_label->setScaledContents(true);

    ui->contact_user_name_label->setText(
        _friend_info->_backname.isEmpty() ? _friend_info->_name : _friend_info->_backname);
}

void ContactUserItem::showRedPoint(bool show) {
    if (show) {
        ui->red_point->show();
    } else {
        ui->red_point->hide();
    }
}

std::shared_ptr<UserInfo> ContactUserItem::getFriendInfo() {
    return _friend_info;
}
