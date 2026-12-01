#ifndef CONTACTUSERITEM_H
#define CONTACTUSERITEM_H

#include <QWidget>
#include "listitembase.h"
#include "userdata.h"

namespace Ui {
class ContactUserItem;
}

// 在联系人列表中展示好友资料或“新的朋友”入口。
class ContactUserItem : public ListItemBase {
    Q_OBJECT
public:
    /** @brief 初始化对象，用于展示好友或联系人条目的资料。 */
    explicit ContactUserItem(QWidget* parent = nullptr);
    /** @brief 释放本对象持有的界面或运行资源，Qt 子对象按所有权关系清理。 */
    ~ContactUserItem();
    // 返回联系人列表用于排列此条目的建议尺寸。
    QSize sizeHint() const override;
    // 将好友审批资料转换为条目持有的用户资料，优先显示备注名。
    void setInfo(std::shared_ptr<AuthInfo> auth_info);
    // 用指定的 UID、名称和头像构造“新的朋友”入口的展示资料。
    void setInfo(int uid, QString name, QString icon);
    // 绑定已有好友资料，按当前备注名和头像刷新条目。
    void setInfo(std::shared_ptr<UserInfo>);
    // 切换条目上好友申请红点的可见性。
    void showRedPoint(bool show = false);
    // 返回条目当前持有的共享用户资料。
    std::shared_ptr<UserInfo> getFriendInfo();

private:
    Ui::ContactUserItem* ui;
    // 当前item保存的用户信息
    std::shared_ptr<UserInfo> _friend_info;
};

#endif // CONTACTUSERITEM_H
