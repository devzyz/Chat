#ifndef CONTACTUSERLIST_H
#define CONTACTUSERLIST_H

#include <QListWidget>
#include "userdata.h"

class ContactUserItem;

/** @brief 展示新朋友入口与联系人列表，管理分页和选择通知。 */
class ContactUserList : public QListWidget {
    Q_OBJECT
public:
    /** @brief 创建联系人列表并连接好友审批及分页事件。 */
    ContactUserList(QWidget* parent = nullptr);
    // 切换“新的朋友”入口的红点；选中该入口时保留当前显示状态。
    void showRedPoint(bool bshow = true);
    /** @brief 从账号 SQLite 请求下一页联系人，查询完成前不重复请求。 */
    void loadNextPage();

private:
    // 建立分组标题与“新的朋友”入口，并默认选中该入口。
    void loadContactUserList();
    bool _loading_contact;
    bool _hasMore = true;
    int _cursor = 0;
    QMap<int, QListWidgetItem*> _items;
    // 按 UID 插入或更新联系人条目，移除本人或已解除关系的条目。
    void applyContact(const QJsonObject& row);

public slots:
    // 点击“新的朋友”时清除红点并打开申请列表，点击好友时请求资料页。
    void itemClicked(QListWidgetItem* item);
signals:
    // 选中“新的朋友”入口时，请求展示好友申请列表。
    void friendApplicationsRequested();
    // 选中联系人时，请求展示该好友的资料。
    void friendDetailsRequested(std::shared_ptr<UserInfo>);

private:
    // 保存的是新的朋友item
    QListWidgetItem* _add_friend_item;
    ContactUserItem* _add_friend_item_inner_widget;
    // 用于保存联系人组的item，以后插入在该组的下方插入
    QListWidgetItem* _contact_item;
};

#endif // CONTACTUSERLIST_H
